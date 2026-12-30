// Pebble Agents owns a separate Ollama store. Never enumerate or delete the user's shared models.
use serde_json::{json, Value};
use std::{
    path::Path,
    process::{Child, Command, Stdio},
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex, MutexGuard, TryLockError,
    },
    time::Duration,
};
use tauri::Manager;

use crate::machine::{number, output};
use crate::process::{own_group, stop_group, Tracked};

/// One Ollama server at a time: a second one on the same store prunes files the
/// first is still downloading.
static LOCK: Mutex<()> = Mutex::new(());
static PULLING: AtomicBool = AtomicBool::new(false);

/// Wait for the store. A chat waits its turn behind another chat, but not
/// behind a download, which can take an hour.
fn acquire(tracked: &Tracked) -> Result<MutexGuard<'static, ()>, String> {
    loop {
        match LOCK.try_lock() {
            Ok(guard) => return Ok(guard),
            Err(TryLockError::Poisoned(e)) => return Ok(e.into_inner()),
            Err(TryLockError::WouldBlock) if PULLING.load(Ordering::Relaxed) => {
                return Err("A model is still downloading. Try again when it finishes.".into())
            }
            Err(TryLockError::WouldBlock) if tracked.cancelled() => return Err("Stopped.".into()),
            Err(TryLockError::WouldBlock) => std::thread::sleep(Duration::from_millis(50)),
        }
    }
}

const BIN: &str = "/Applications/Ollama.app/Contents/Resources/ollama";
/// Registry tag, minimum unified RAM (GiB), approximate download (decimal MB).
const CATALOG: &[(&str, u64, u64)] = &[
    ("llama3.2:1b", 8, 1300),
    ("qwen3:1.7b", 8, 1400),
    ("qwen2.5-coder:3b", 8, 1900),
    ("qwen3:4b", 12, 2500),
    ("qwen2.5-coder:7b", 16, 4700),
    ("qwen3:8b", 16, 5200),
];

fn fits(ram: u64, free: u64, min: u64, mb: u64, installed: bool) -> bool {
    ram >= min && (installed || free >= mb + 3000)
}

struct Server(Child);
impl Drop for Server {
    fn drop(&mut self) {
        // The group, so the runner that holds the model in memory goes too.
        stop_group(&mut self.0);
    }
}

fn request(dir: &Path, op: &str, model: &str, body: Value, tracked: &Tracked) -> Result<Value, String> {
    if !cfg!(all(target_os = "macos", target_arch = "aarch64")) {
        return Err("Managed models currently require an Apple silicon Mac.".into());
    }
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let ram = number(Some(&output("/usr/sbin/sysctl", &["-n", "hw.memsize"])?))? >> 30;
    let free = number(
        output("/bin/df", &["-k", dir.to_str().ok_or("Invalid storage path")?])?
            .lines()
            .nth(1)
            .and_then(|l| l.split_whitespace().nth(3)),
    )? * 1024
        / 1_000_000;
    let installed = |id: &str| {
        let (name, tag) = id.split_once(':').unwrap();
        dir.join("manifests/registry.ollama.ai/library")
            .join(name)
            .join(tag)
            .is_file()
    };
    let ready = Path::new(BIN).is_file();
    if op == "list" {
        let models: Vec<_> = CATALOG
            .iter()
            .filter(|&&(id, min, mb)| fits(ram, free, min, mb, installed(id)))
            .map(|&(id, _, mb)| json!({"id":id,"mb":mb,"installed":installed(id)}))
            .collect();
        return Ok(json!({"ram":ram,"free":free,"ready":ready,"models":models}));
    }
    let &(_, min, mb) = CATALOG.iter().find(|m| m.0 == model).ok_or("Unknown model")?;
    if !ready {
        return Err("Install Ollama in Applications first.".into());
    }
    if op != "delete" && !fits(ram, free, min, mb, installed(model)) {
        return Err("Insufficient RAM or free storage.".into());
    }
    let (method, route, data) = match op {
        "pull" if !installed(model) => ("POST", "pull", json!({"model":model,"stream":false})),
        "delete" if installed(model) => ("DELETE", "delete", json!({"model":model})),
        "chat" if installed(model) => {
            let pressure = output("/usr/bin/memory_pressure", &["-Q"])?;
            let pct = number(pressure.split_whitespace().last().map(|v| v.trim_end_matches('%')))?;
            if pct < 15 {
                return Err("Memory pressure is high. Close other apps and try again.".into());
            }
            let mut data = json!({"model":model,"stream":false,"keep_alive":0,"messages":body["messages"],
                "options":{"num_ctx":8192,"num_predict":1536,"temperature":0}});
            if model.starts_with("qwen3:") {
                data["think"] = json!(false)
            }
            if body["tools"].is_array() {
                data["tools"] = body["tools"].clone()
            }
            ("POST", "chat", data)
        }
        _ => return Err("Model state changed. Refresh the library.".into()),
    };
    // Start only for this request, with one runner and no cloud fallback.
    let addr = std::net::TcpListener::bind("127.0.0.1:0")
        .and_then(|l| l.local_addr())
        .map_err(|e| e.to_string())?;
    let mut serve = Command::new(BIN);
    own_group(&mut serve);
    let mut server = Server(
        serve
            .arg("serve")
            .env("OLLAMA_HOST", addr.to_string())
            .env("OLLAMA_MODELS", dir)
            .env("OLLAMA_NO_CLOUD", "1")
            .env("OLLAMA_NUM_PARALLEL", "1")
            .env("OLLAMA_MAX_LOADED_MODELS", "1")
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|e| e.to_string())?,
    );
    tracked.spawned(server.0.id());
    let client = ureq::AgentBuilder::new()
        .redirects(0)
        .timeout(Duration::from_secs(if op == "pull" { 3600 } else { 300 }))
        .build();
    for _ in 0..100 {
        if server.0.try_wait().map_err(|e| e.to_string())?.is_some() {
            return Err("Ollama stopped during startup.".into());
        }
        if client.get(&format!("http://{addr}/api/version")).call().is_ok() {
            let response = client
                .request(method, &format!("http://{addr}/api/{route}"))
                .send_json(data)
                .map_err(|e| match e {
                    ureq::Error::Status(_, r) => r
                        .into_json::<Value>()
                        .ok()
                        .and_then(|v| v["error"].as_str().map(String::from))
                        .unwrap_or("Ollama rejected this request.".into()),
                    _ => e.to_string(),
                })?;
            if op == "delete" {
                return Ok(Value::Null);
            }
            return response.into_json().map_err(|e| e.to_string());
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    Err("Ollama did not start.".into())
}

#[tauri::command]
pub async fn local_model(
    app: tauri::AppHandle,
    op: String,
    model: String,
    body: Option<Value>,
    id: Option<String>,
) -> Result<Value, String> {
    let dir = app
        .path()
        .app_local_data_dir()
        .map_err(|e| e.to_string())?
        .join("forge-ollama");
    tauri::async_runtime::spawn_blocking(move || {
        let tracked = Tracked::start(id).ok_or("Stopped.")?;
        // Reading the catalog starts no server, so it never waits for one.
        let _guard = if op == "list" { None } else { Some(acquire(&tracked)?) };
        let pulling = op == "pull";
        PULLING.fetch_or(pulling, Ordering::Relaxed);
        let result = request(&dir, &op, &model, body.unwrap_or_default(), &tracked);
        PULLING.fetch_and(!pulling, Ordering::Relaxed);
        result
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn filters_before_download() {
        assert!(!fits(8, 90000, 16, 5200, false));
        assert!(!fits(8, 4000, 8, 1400, false));
        assert!(fits(8, 4400, 8, 1400, false));
        assert!(fits(8, 1000, 8, 1400, true));
    }
    #[test]
    fn a_download_is_reported_instead_of_waited_for() {
        let tracked = Tracked::start(None).unwrap();
        let guard = acquire(&tracked).unwrap();
        PULLING.store(true, Ordering::Relaxed);
        let blocked = std::thread::spawn(move || acquire(&tracked).map(|_| ()))
            .join()
            .unwrap();
        PULLING.store(false, Ordering::Relaxed);
        drop(guard);
        assert!(blocked.unwrap_err().contains("downloading"));
    }
    #[test]
    #[ignore = "Downloads a model into Pebble Agents' private store on Apple silicon"]
    fn local_smoke() {
        let dir = std::path::PathBuf::from(std::env::var("FORGE_MODEL_DIR").unwrap());
        let id = "llama3.2:1b";
        let request = |dir: &Path, op: &str, model: &str, body: Value| {
            super::request(dir, op, model, body, &Tracked::start(None).unwrap())
        };
        let list = request(&dir, "list", "", Value::Null).unwrap();
        let item = list["models"]
            .as_array()
            .unwrap()
            .iter()
            .find(|m| m["id"] == id)
            .unwrap();
        if item["installed"] == false {
            request(&dir, "pull", id, Value::Null).unwrap();
        }
        let reply = request(
            &dir,
            "chat",
            id,
            json!({"messages":[{"role":"user","content":"Reply with only hello."}]}),
        )
        .unwrap();
        assert!(!reply["message"]["content"].as_str().unwrap().is_empty());
        let call=request(&dir,"chat",id,json!({
            "messages":[{"role":"system","content":"Use the requested tool."},{"role":"user","content":"Call forge_check with value hello."}],
            "tools":[{"type":"function","function":{"name":"forge_check","description":"Check the installation","parameters":{"type":"object","properties":{"value":{"type":"string"}},"required":["value"]}}}]
        })).unwrap();
        let function = &call["message"]["tool_calls"][0]["function"];
        assert_eq!(function["name"], "forge_check", "{call}");
        assert_eq!(function["arguments"]["value"], "hello");
    }
}
