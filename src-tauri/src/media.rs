//! Images and short videos made on this Mac with stable-diffusion.cpp.
//!
//! The engine and every model file are pinned by SHA-256: nothing is used until
//! its hash matches. Files live in Pebble Agents' own folder, and each run is its own
//! process, so the memory is free again as soon as the result exists.
use base64::Engine;
use serde_json::{json, Value};
use std::{
    path::{Path, PathBuf},
    process::{Command, Stdio},
    sync::Mutex,
    time::{Duration, Instant},
};
use tauri::Manager;

use crate::machine::{number, output};
use crate::process::{own_group, stop_group, Tracked};

/// One download or run at a time: two models rarely fit in memory together.
static LOCK: Mutex<()> = Mutex::new(());

/// A pinned download: local name, address, size (decimal MB), SHA-256.
struct File(&'static str, &'static str, u64, &'static str);

const ENGINE: File = File(
    "engine.zip",
    "https://github.com/leejet/stable-diffusion.cpp/releases/download/master-1352-400a530/sd-master-400a530-bin-Darwin-macOS-26.7.3-arm64.zip",
    50,
    "102e391f5a3cebfba1c31aa78d00bf3f26a6f5fcb013e5100797234af396a904",
);

struct Model {
    id: &'static str,
    kind: &'static str,
    /// Minimum memory (GiB).
    ram: u64,
    files: &'static [(&'static str, File)],
    args: &'static [&'static str],
}

const CATALOG: &[Model] = &[
    Model {
        id: "sdxs-512",
        kind: "image",
        ram: 8,
        files: &[(
            "--model",
            File(
                "sdxs-512.safetensors",
                "https://huggingface.co/akleine/sdxs-512/resolve/17ef024d73ebee1db9b0643f9c90454dae6c5772/sdxs.safetensors",
                883,
                "6cca5bfd11b588cdfb4602018c7e623d24c95fdfdc5ab2d4b9e6978b3186980f",
            ),
        )],
        args: &["--steps", "1", "--cfg-scale", "1", "--width", "512", "--height", "512"],
    },
    Model {
        id: "dreamshaper-8-lcm",
        kind: "image",
        ram: 8,
        files: &[(
            "--model",
            File(
                "dreamshaper-8-lcm.safetensors",
                "https://huggingface.co/Lykon/dreamshaper-8-lcm/resolve/4645d8bc6a8e6b106d21606d63e8460cdad4f1a6/DreamShaper8_LCM.safetensors",
                2134,
                "a4f3e1526c5dc4fcbe342f5c410d83ae202c7a415fcefcbb92e0f93fcd0a87c3",
            ),
        )],
        args: &[
            "--steps", "8", "--cfg-scale", "1.5", "--sampling-method", "lcm", "--width", "512", "--height", "512",
            "--vae-tiling",
        ],
    },
    Model {
        id: "wan2.1-1.3b",
        kind: "video",
        ram: 8,
        files: &[
            (
                "--diffusion-model",
                File(
                    "wan2.1-t2v-1.3b-q4.gguf",
                    "https://huggingface.co/calcuis/wan-1.3b-gguf/resolve/0652f175f44055eb60cca26dd7cd89c14abe22ce/wan2.1_t2v_1.3b-q4_k_m.gguf",
                    1034,
                    "f3c1a3fb984d49d3963cc4a93d4f5103deef5909eb5e948513fb6c6d582a350e",
                ),
            ),
            (
                "--t5xxl",
                File(
                    "umt5-xxl-q3.gguf",
                    "https://huggingface.co/city96/umt5-xxl-encoder-gguf/resolve/b535255bee98c2b0a59ea7c0ae2dcd0c6657b3b7/umt5-xxl-encoder-Q3_K_S.gguf",
                    2858,
                    "f64f8d6dc4d8a24276df69d0ccea789aae686f7417950a41e6568c30cb478a5c",
                ),
            ),
            (
                "--vae",
                File(
                    "wan2.1-vae.gguf",
                    "https://huggingface.co/calcuis/wan-1.3b-gguf/resolve/0652f175f44055eb60cca26dd7cd89c14abe22ce/pig_wan_vae_fp32-f16.gguf",
                    254,
                    "290e463b9d6680146cfd06e5740adb918b239ac8aef1f64f9d4d35fa11747bcd",
                ),
            ),
        ],
        args: &[
            "--mode", "vid_gen", "--steps", "20", "--cfg-scale", "6", "--flow-shift", "3", "--width", "480",
            "--height", "272", "--video-frames", "33", "--fps", "16", "--vae-tiling",
        ],
    },
];

/// Room left over after a download, so the Mac itself keeps working.
const SPARE_MB: u64 = 3000;
const RUN_LIMIT: Duration = Duration::from_secs(3600);
const MAX_PROMPT: usize = 2000;

fn size_mb(path: &Path) -> u64 {
    std::fs::metadata(path).map_or(0, |m| m.len() / 1_000_000)
}

fn engine_bin(dir: &Path) -> PathBuf {
    dir.join("engine").join("sd-cli")
}

fn installed(dir: &Path, model: &Model) -> bool {
    engine_bin(dir).is_file() && model.files.iter().all(|(_, f)| dir.join(f.0).is_file())
}

/// Megabytes still to download, counting the engine the first time.
fn missing_mb(dir: &Path, model: &Model) -> u64 {
    let engine = if engine_bin(dir).is_file() { 0 } else { ENGINE.2 };
    let files = model.files.iter().filter(|(_, f)| !dir.join(f.0).is_file());
    engine
        + files
            .map(|(_, f)| f.2.saturating_sub(size_mb(&part(dir, f))))
            .sum::<u64>()
}

fn part(dir: &Path, file: &File) -> PathBuf {
    dir.join(format!("{}.part", file.0))
}

/// Wait for a child, ending it (and all it started) on Stop or after `limit`.
fn finish(mut cmd: Command, tracked: &Tracked, limit: Duration) -> Result<bool, String> {
    own_group(&mut cmd);
    let mut child = cmd.stdin(Stdio::null()).spawn().map_err(|e| e.to_string())?;
    tracked.spawned(child.id());
    let started = Instant::now();
    loop {
        if let Some(status) = child.try_wait().map_err(|e| e.to_string())? {
            return if tracked.cancelled() {
                Err("Stopped.".into())
            } else {
                Ok(status.success())
            };
        }
        if tracked.cancelled() || started.elapsed() > limit {
            stop_group(&mut child);
            return Err(if tracked.cancelled() {
                "Stopped."
            } else {
                "It took too long, so Pebble Agents stopped it."
            }
            .into());
        }
        std::thread::sleep(Duration::from_millis(200));
    }
}

/// Fetch a pinned file, continuing a partial one, and keep it only if it is
/// exactly the file that was pinned.
fn fetch(dir: &Path, file: &File, tracked: &Tracked) -> Result<PathBuf, String> {
    let done = dir.join(file.0);
    if done.is_file() {
        return Ok(done);
    }
    let part = part(dir, file);
    if size_mb(&part) < file.2 {
        let mut curl = Command::new("/usr/bin/curl");
        curl.args(["-fsSL", "--proto", "=https", "--retry", "3", "-C", "-", "-o"])
            .arg(&part)
            .arg(file.1);
        if !finish(curl, tracked, Duration::from_secs(6 * 3600))? {
            return Err(
                "The download was interrupted. Check your internet and try again; it continues where it stopped."
                    .into(),
            );
        }
    }
    let path = part.to_str().ok_or("Invalid storage path")?;
    let hash = output("/usr/bin/shasum", &["-a", "256", path])?;
    if hash.split_whitespace().next() != Some(file.3) {
        let _ = std::fs::remove_file(&part);
        return Err("The downloaded file was damaged or changed, so Pebble Agents deleted it. Try again.".into());
    }
    std::fs::rename(&part, &done).map_err(|e| e.to_string())?;
    Ok(done)
}

fn find(dir: &Path, name: &str) -> Option<PathBuf> {
    std::fs::read_dir(dir).ok()?.flatten().find_map(|e| {
        let path = e.path();
        if path.is_dir() {
            find(&path, name)
        } else {
            (e.file_name() == name).then_some(path)
        }
    })
}

/// Download the engine and unpack it into `engine/`, next to its libraries.
fn install_engine(dir: &Path, tracked: &Tracked) -> Result<(), String> {
    if engine_bin(dir).is_file() {
        return Ok(());
    }
    let zip = fetch(dir, &ENGINE, tracked)?;
    let unpacked = dir.join("engine.new");
    let _ = std::fs::remove_dir_all(&unpacked);
    let ok = Command::new("/usr/bin/ditto")
        .arg("-xk")
        .arg(&zip)
        .arg(&unpacked)
        .status();
    let _ = std::fs::remove_file(&zip);
    if !ok.is_ok_and(|s| s.success()) {
        return Err("Pebble Agents couldn’t unpack the image engine. Try again.".into());
    }
    let bin = find(&unpacked, "sd-cli").ok_or("The image engine is incomplete.")?;
    let _ = std::fs::remove_dir_all(dir.join("engine"));
    std::fs::rename(bin.parent().ok_or("Invalid storage path")?, dir.join("engine")).map_err(|e| e.to_string())?;
    let _ = std::fs::remove_dir_all(&unpacked);
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(engine_bin(dir), std::fs::Permissions::from_mode(0o755));
    }
    Ok(())
}

fn generate(dir: &Path, model: &Model, prompt: &str, tracked: &Tracked) -> Result<Value, String> {
    let prompt = prompt.trim();
    if prompt.is_empty() || prompt.len() > MAX_PROMPT {
        return Err("Describe what you want in up to 2,000 characters.".into());
    }
    let pressure = output("/usr/bin/memory_pressure", &["-Q"])?;
    if number(pressure.split_whitespace().last().map(|v| v.trim_end_matches('%')))? < 15 {
        return Err("Your Mac is low on memory. Close a few apps and try again.".into());
    }
    let (name, mime) = if model.kind == "video" {
        ("result.webm", "video/webm")
    } else {
        ("result.png", "image/png")
    };
    let out = dir.join(name);
    let log = dir.join("last-run.log");
    let _ = std::fs::remove_file(&out);
    let errors = std::fs::File::create(&log).map_err(|e| e.to_string())?;
    let mut cmd = Command::new(engine_bin(dir));
    cmd.current_dir(dir.join("engine"))
        .args(model.args)
        .args(["--seed", "-1", "--prompt", prompt, "--output"])
        .arg(&out)
        .stdout(Stdio::null())
        .stderr(errors);
    for (flag, file) in model.files {
        cmd.arg(flag).arg(dir.join(file.0));
    }
    let ok = finish(cmd, tracked, RUN_LIMIT)?;
    let bytes = std::fs::read(&out).unwrap_or_default();
    let _ = std::fs::remove_file(&out);
    if !ok || bytes.is_empty() {
        let text = std::fs::read_to_string(&log).unwrap_or_default();
        let last = text
            .lines()
            .rev()
            .find(|l| !l.trim().is_empty())
            .unwrap_or("no details");
        return Err(format!(
            "This model couldn’t finish on your Mac. It may need more memory or a newer macOS. ({last})"
        ));
    }
    Ok(json!({"mime": mime, "data": base64::engine::general_purpose::STANDARD.encode(bytes)}))
}

/// Free space where the models live (decimal MB).
fn free_mb(dir: &Path) -> Result<u64, String> {
    let df = output("/bin/df", &["-k", dir.to_str().ok_or("Invalid storage path")?])?;
    let blocks = df.lines().nth(1).and_then(|l| l.split_whitespace().nth(3));
    Ok(number(blocks)? * 1024 / 1_000_000)
}

fn request(dir: &Path, op: &str, id: &str, prompt: &str, tracked: &Tracked) -> Result<Value, String> {
    if !cfg!(all(target_os = "macos", target_arch = "aarch64")) {
        return Err("Making images on your computer needs an Apple silicon Mac.".into());
    }
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let ram = number(Some(&output("/usr/sbin/sysctl", &["-n", "hw.memsize"])?))? >> 30;
    let free = free_mb(dir)?;
    let fits = |m: &Model| ram >= m.ram && (installed(dir, m) || free >= missing_mb(dir, m) + SPARE_MB);
    if op == "list" {
        let models: Vec<_> = CATALOG
            .iter()
            .filter(|m| fits(m))
            .map(|m| {
                json!({"id": m.id, "kind": m.kind, "installed": installed(dir, m),
                "mb": m.files.iter().map(|(_, f)| f.2).sum::<u64>(), "left": missing_mb(dir, m)})
            })
            .collect();
        return Ok(json!({"ram": ram, "free": free, "models": models}));
    }
    let model = CATALOG.iter().find(|m| m.id == id).ok_or("Unknown model")?;
    let _guard = LOCK
        .try_lock()
        .map_err(|_| "Pebble Agents is still busy with another image or video. Try again when it finishes.")?;
    match op {
        "pull" if !fits(model) => Err("There isn’t enough free space or memory for this model.".into()),
        "pull" => {
            install_engine(dir, tracked)?;
            for (_, file) in model.files {
                fetch(dir, file, tracked)?;
            }
            Ok(Value::Null)
        }
        "generate" if installed(dir, model) => generate(dir, model, prompt, tracked),
        "delete" => {
            for (_, file) in model.files {
                let _ = std::fs::remove_file(dir.join(file.0));
                let _ = std::fs::remove_file(part(dir, file));
            }
            Ok(Value::Null)
        }
        _ => Err("Download this model first.".into()),
    }
}

/// `op`: list, pull, generate or delete. Stop a pull or a run with `shell_cancel`.
#[tauri::command]
pub async fn local_media(
    app: tauri::AppHandle,
    op: String,
    model: Option<String>,
    prompt: Option<String>,
    id: Option<String>,
) -> Result<Value, String> {
    let dir = app
        .path()
        .app_local_data_dir()
        .map_err(|e| e.to_string())?
        .join("forge-media");
    tauri::async_runtime::spawn_blocking(move || {
        let tracked = Tracked::start(id).ok_or("Stopped.")?;
        request(
            &dir,
            &op,
            &model.unwrap_or_default(),
            &prompt.unwrap_or_default(),
            &tracked,
        )
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("forge_media_{name}_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn every_download_is_pinned() {
        for f in CATALOG.iter().flat_map(|m| m.files).map(|(_, f)| f).chain([&ENGINE]) {
            assert!(f.1.starts_with("https://"), "{}", f.1);
            assert!(!f.1.contains("/resolve/main/"), "{} can change", f.1);
            assert!(f.3.len() == 64 && f.3.bytes().all(|b| b.is_ascii_hexdigit()), "{}", f.0);
        }
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn a_file_that_does_not_match_its_hash_is_deleted() {
        let dir = temp("hash");
        let tracked = Tracked::start(None).unwrap();
        // Already complete, so nothing is downloaded: only the check runs.
        let bad = File("a.bin", "https://localhost/none", 0, ENGINE.3);
        std::fs::write(dir.join("a.bin.part"), b"changed").unwrap();
        assert!(fetch(&dir, &bad, &tracked).unwrap_err().contains("damaged"));
        assert!(!dir.join("a.bin.part").exists() && !dir.join("a.bin").exists());

        let hello = "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824";
        std::fs::write(dir.join("a.bin.part"), b"hello").unwrap();
        assert!(fetch(&dir, &File("a.bin", "https://localhost/none", 0, hello), &tracked).is_ok());
        assert!(dir.join("a.bin").exists());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_model_is_installed_only_with_its_engine_and_every_file() {
        let dir = temp("installed");
        let video = CATALOG.iter().find(|m| m.kind == "video").unwrap();
        let all: u64 = video.files.iter().map(|(_, f)| f.2).sum();
        assert_eq!(missing_mb(&dir, video), all + ENGINE.2);
        for (_, f) in video.files {
            std::fs::write(dir.join(f.0), b"x").unwrap();
        }
        assert!(!installed(&dir, video));
        std::fs::create_dir_all(dir.join("engine")).unwrap();
        std::fs::write(engine_bin(&dir), b"x").unwrap();
        assert!(installed(&dir, video));
        assert_eq!(missing_mb(&dir, video), 0);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    #[ignore = "Downloads the engine and a model (about 1 GB) on Apple silicon"]
    fn media_smoke() {
        let dir = PathBuf::from(std::env::var("FORGE_MEDIA_DIR").unwrap());
        let id = std::env::var("FORGE_MEDIA_MODEL").unwrap_or("sdxs-512".into());
        let run = |op: &str| request(&dir, op, &id, "a red apple on a table", &Tracked::start(None).unwrap());
        run("pull").unwrap();
        let made = run("generate").unwrap();
        assert!(made["data"].as_str().unwrap().len() > 1000);
    }
}
