//! What this Mac has and how busy it is.

use std::process::Command;

use serde_json::{json, Value};

/// Run a system tool and return what it printed.
pub fn output(bin: &str, args: &[&str]) -> Result<String, String> {
    let out = Command::new(bin).args(args).output().map_err(|e| e.to_string())?;
    if !out.status.success() {
        return Err(format!("Cannot read hardware information with {bin}"));
    }
    Ok(String::from_utf8_lossy(&out.stdout).to_string())
}

/// A number from a tool's output; an unreadable one is an error, never a guess.
pub fn number(s: Option<&str>) -> Result<u64, String> {
    s.and_then(|v| v.trim().parse().ok())
        .ok_or_else(|| "Could not verify system resources.".into())
}

fn parse_stats(sample: &str) -> Result<Value, String> {
    let cpu = sample
        .lines()
        .rev()
        .find(|s| s.starts_with("CPU usage:"))
        .and_then(|s| s.split(',').next_back())
        .and_then(|s| s.trim().split('%').next())
        .and_then(|s| s.parse::<f64>().ok())
        .ok_or("CPU sample unavailable")?;
    let ram = sample
        .lines()
        .rev()
        .find_map(|s| s.strip_prefix("PhysMem: "))
        .and_then(|s| s.split_whitespace().next())
        .ok_or("RAM sample unavailable")?;
    let used = ram
        .trim_end_matches(['K', 'M', 'G'])
        .parse::<f64>()
        .map_err(|_| "Unknown memory unit")?;
    let mb = match ram.chars().last() {
        Some('K') => used / 1024.,
        Some('M') => used,
        Some('G') => used * 1024.,
        _ => return Err("Unknown memory unit".into()),
    };
    Ok(json!({"cpu":100.-cpu,"ram":mb/1024.}))
}

#[tauri::command]
pub async fn machine_stats() -> Result<Value, String> {
    if !cfg!(target_os = "macos") {
        return Err("System metrics require macOS.".into());
    }
    tauri::async_runtime::spawn_blocking(|| parse_stats(&output("/usr/bin/top", &["-l", "2", "-n", "0", "-s", "1"])?))
        .await
        .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn latest_stats() {
        let sample =
            "CPU usage: 99% idle\nCPU usage: 16.68% user, 12.9% sys, 71.22% idle \nPhysMem: 7680M used (123M wired)";
        let value = parse_stats(sample).unwrap();
        assert_eq!(value["ram"], 7.5);
        assert!((value["cpu"].as_f64().unwrap() - 28.78).abs() < 0.01);
        assert!(parse_stats("").is_err());
    }
}
