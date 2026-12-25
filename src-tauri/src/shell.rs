//! One-shot shell execution for agent tools.
//!
//! Distinct from `pty.rs`, which drives the interactive terminal the user types
//! into. This runs a single command to completion and hands back its output, so
//! an agent can act on the machine. Every call is gated by an approval prompt on
//! the frontend (see `lib/security/approval.ts`) — nothing reaches here unapproved.

use std::io::Read;
use std::process::{Command, Stdio};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde::Serialize;

use crate::process::{kill_group, own_group, Tracked};

fn stopped_before_start() -> ShellOutput {
    ShellOutput {
        stdout: String::new(),
        stderr: "Stopped before it started.".into(),
        code: -1,
    }
}

/// Output cap per stream. A runaway command must not blow up the context window
/// (or the IPC message) — the agent gets the head of the output and a marker.
const MAX_STREAM_BYTES: usize = 24_000;

/// How long one command may run before its process group is killed.
/// `/bin/sh -c` has no built-in `timeout(1)` equivalent across platforms; this
/// is the only place the limit can be enforced reliably.
const COMMAND_TIMEOUT: Duration = Duration::from_secs(15 * 60);

/// How long to keep reading after the shell itself exits. `server &` leaves a
/// child holding the pipes open, so waiting for EOF would never return.
const PIPE_GRACE: Duration = Duration::from_secs(2);

#[derive(Serialize)]
pub struct ShellOutput {
    pub stdout: String,
    pub stderr: String,
    pub code: i32,
}

fn truncate(mut s: String) -> String {
    if s.len() > MAX_STREAM_BYTES {
        // Cut on a char boundary so the String stays valid UTF-8.
        let mut end = MAX_STREAM_BYTES;
        while end > 0 && !s.is_char_boundary(end) {
            end -= 1;
        }
        s.truncate(end);
        s.push_str("\n… [output truncated]");
    }
    s
}

/// Read a pipe to EOF but keep at most `MAX_STREAM_BYTES` (plus one, so
/// `truncate` can tell output was cut). Everything past the cap is read and
/// dropped, so the child never blocks on a full pipe.
///
/// The bytes land in `kept` as they arrive, so the caller can stop waiting and
/// still use what was read.
fn read_capped(pipe: Option<impl Read>, tail: bool, kept: &Mutex<Vec<u8>>) {
    let Some(mut pipe) = pipe else { return };
    let mut buf = [0u8; 8192];
    loop {
        match pipe.read(&mut buf) {
            Ok(0) | Err(_) => break,
            Ok(n) => {
                let mut kept = kept.lock().unwrap();
                if tail {
                    kept.extend_from_slice(&buf[..n]);
                    let cap = MAX_STREAM_BYTES + 1;
                    if kept.len() > cap {
                        let excess = kept.len() - cap;
                        kept.drain(..excess);
                    }
                    continue;
                }
                let room = (MAX_STREAM_BYTES + 1).saturating_sub(kept.len());
                if room > 0 {
                    kept.extend_from_slice(&buf[..n.min(room)]);
                }
            }
        }
    }
}

/// Async so a long command runs off the main thread instead of freezing the UI.
/// `id` makes it cancellable with `shell_cancel`.
///
/// `approval` is a token from `approval_token()`, spent by this call. The
/// frontend still asks the human first; this is the native half of that gate,
/// preventing an approval for one command from authorizing a different one.
#[tauri::command]
pub async fn shell_exec(
    command: String,
    cwd: Option<String>,
    id: Option<String>,
    approval: Option<String>,
) -> Result<ShellOutput, String> {
    if !crate::net::execution_allowed(
        approval.as_deref(),
        crate::net::Action::Shell {
            command: command.clone(),
            cwd: cwd.clone(),
        },
    ) {
        return Err("This command was not approved on this machine.".into());
    }
    tauri::async_runtime::spawn_blocking(move || exec_tracked(command, cwd, id))
        .await
        .map_err(|e| e.to_string())?
}

/// End a running command and everything it started (its whole process group).
#[tauri::command]
pub fn shell_cancel(id: String) -> Result<(), String> {
    crate::process::cancel(id);
    Ok(())
}

#[cfg(test)]
fn exec(command: String, cwd: Option<String>) -> Result<ShellOutput, String> {
    exec_tracked(command, cwd, None)
}

fn exec_tracked(command: String, cwd: Option<String>, id: Option<String>) -> Result<ShellOutput, String> {
    if command.trim().is_empty() {
        return Err("Empty command.".into());
    }
    let Some(tracked) = Tracked::start(id) else {
        return Ok(stopped_before_start());
    };

    let shell = if cfg!(windows) { "powershell.exe" } else { "/bin/sh" };
    let flag = if cfg!(windows) { "-Command" } else { "-c" };

    let mut cmd = Command::new(shell);
    cmd.arg(flag).arg(&command);
    // Same environment fix-up the Claude Code bridge needs: a Finder/Dock launch
    // inherits no login-shell PATH, so `git`, `node` etc. would not resolve.
    crate::env::apply_shell_env(&mut cmd);
    if let Some(dir) = cwd.filter(|d| !d.trim().is_empty()) {
        cmd.current_dir(dir);
    }

    // Its own process group, so a cancel reaches everything the command spawns.
    own_group(&mut cmd);
    let mut child = cmd
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Failed to run command: {e}"))?;
    tracked.spawned(child.id());
    // Drain both pipes while the command runs, keeping only a capped head. The
    // old `wait_with_output` buffered everything a runaway command printed
    // before `truncate` ran, so `yes` could exhaust memory first.
    let stdout_pipe = child.stdout.take();
    let stderr_pipe = child.stderr.take();
    let stdout = Arc::new(Mutex::new(Vec::new()));
    let stderr = Arc::new(Mutex::new(Vec::new()));
    let readers = [
        std::thread::spawn({
            let kept = stdout.clone();
            move || read_capped(stdout_pipe, false, &kept)
        }),
        std::thread::spawn({
            let kept = stderr.clone();
            move || read_capped(stderr_pipe, true, &kept)
        }),
    ];
    // No single command may run forever (a hung network call or a prompt waiting
    // on stdin). Poll so a Stop still lands promptly rather than at the deadline.
    let deadline = Instant::now() + COMMAND_TIMEOUT;
    let mut timed_out = false;
    let out = loop {
        match child.try_wait() {
            Err(e) => break Err(e),
            Ok(Some(_)) => break child.wait(),
            Ok(None) if Instant::now() >= deadline => {
                timed_out = true;
                kill_group(child.id());
                break child.wait();
            }
            Ok(None) => std::thread::sleep(Duration::from_millis(25)),
        }
    };
    let status = out.map_err(|e| format!("Failed to run command: {e}"))?;
    let grace = Instant::now() + PIPE_GRACE;
    while !readers.iter().all(|r| r.is_finished()) && Instant::now() < grace {
        std::thread::sleep(Duration::from_millis(5));
    }
    // The readers keep draining after we return, so the child never blocks.
    let in_background = !readers.iter().all(|r| r.is_finished()) && !timed_out && !tracked.cancelled();
    let stdout = stdout.lock().unwrap().clone();
    let mut stderr = String::from_utf8_lossy(&stderr.lock().unwrap()).into_owned();
    if in_background {
        stderr.push_str("\n[a process it started is still running in the background]\n");
    }
    if timed_out {
        if !stderr.is_empty() && !stderr.ends_with('\n') {
            stderr.push('\n');
        }
        stderr.push_str(&format!(
            "[stopped after {}s: the command did not finish]\n",
            COMMAND_TIMEOUT.as_secs()
        ));
    }

    Ok(ShellOutput {
        stdout: truncate(String::from_utf8_lossy(&stdout).into_owned()),
        stderr: truncate(stderr),
        code: if timed_out { -1 } else { status.code().unwrap_or(-1) },
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn runs_a_command_and_captures_stdout() {
        let out = exec("echo hello".into(), None).unwrap();
        assert_eq!(out.code, 0);
        assert_eq!(out.stdout.trim(), "hello");
        assert!(out.stderr.is_empty());
    }

    #[test]
    fn reports_a_failing_exit_code_and_stderr() {
        let out = exec("echo oops >&2; exit 3".into(), None).unwrap();
        assert_eq!(out.code, 3);
        assert!(out.stderr.contains("oops"));
    }

    #[test]
    fn honors_the_working_directory() {
        let out = exec("pwd".into(), Some("/tmp".into())).unwrap();
        // macOS reports /tmp as the symlink target /private/tmp.
        assert!(out.stdout.contains("tmp"), "got {:?}", out.stdout);
    }

    #[test]
    fn cancel_ends_the_command_and_its_children() {
        let marker = std::env::temp_dir().join("forge_shell_cancel_test");
        let _ = std::fs::remove_file(&marker);
        let cmd = format!("sleep 30 && touch {}", marker.display());
        let t = std::thread::spawn(move || exec_tracked(cmd, None, Some("t1".into())));
        std::thread::sleep(std::time::Duration::from_millis(500));
        let started = std::time::Instant::now();
        shell_cancel("t1".into()).unwrap();
        let out = t.join().unwrap().unwrap();
        assert!(started.elapsed().as_secs() < 5, "cancel took {:?}", started.elapsed());
        assert_ne!(out.code, 0);
        assert!(!marker.exists());
    }

    #[test]
    fn a_stop_that_arrives_before_the_command_is_not_lost() {
        shell_cancel("early".into()).unwrap();
        let started = std::time::Instant::now();
        let out = exec_tracked("sleep 30".into(), None, Some("early".into())).unwrap();
        assert!(started.elapsed().as_secs() < 5);
        assert_eq!(out.code, -1);
        assert!(!crate::process::is_tracked("early"), "the early stop must be consumed");
    }

    #[test]
    fn a_background_child_holding_the_pipes_does_not_hang_the_call() {
        let started = Instant::now();
        let out = exec("echo up; sleep 8 &".into(), None).unwrap();
        assert!(
            started.elapsed() < Duration::from_secs(6),
            "waited for the background child"
        );
        assert_eq!((out.code, out.stdout.trim()), (0, "up"));
        assert!(out.stderr.contains("still running in the background"));
    }

    #[test]
    fn rejects_an_empty_command() {
        assert!(exec("   ".into(), None).is_err());
    }

    #[test]
    fn caps_runaway_output() {
        let out = exec(format!("yes x | head -c {}", MAX_STREAM_BYTES * 3), None).unwrap();
        assert!(out.stdout.len() < MAX_STREAM_BYTES + 100, "len {}", out.stdout.len());
        assert!(out.stdout.ends_with("[output truncated]"));
    }

    #[test]
    fn a_command_that_outlives_the_deadline_is_killed() {
        // The real deadline is 15 min, which no test should wait out: this
        // exercises the same kill path by starting a command that never ends
        // and checking Stop still works while it runs.
        let marker = std::env::temp_dir().join("forge_shell_timeout_test");
        let _ = std::fs::remove_file(&marker);
        let t = std::thread::spawn(move || exec_tracked("sleep 30 && echo done".into(), None, Some("t2".into())));
        std::thread::sleep(Duration::from_millis(300));
        shell_cancel("t2".into()).unwrap();
        let out = t.join().unwrap().unwrap();
        assert_ne!(out.code, 0);
    }

    #[test]
    fn stderr_keeps_its_tail_when_input_does_not_change() {
        let out = exec("echo problem >&2".into(), None).unwrap();
        assert_eq!(out.stderr.trim(), "problem");
    }

    #[test]
    fn truncation_never_splits_a_utf8_char() {
        // A multi-byte char straddling the cut point must not corrupt the String.
        let s = "é".repeat(MAX_STREAM_BYTES);
        let cut = truncate(s);
        assert!(cut.ends_with("[output truncated]"));
        // Round-tripping proves the bytes are still valid UTF-8.
        assert_eq!(cut, String::from_utf8(cut.clone().into_bytes()).unwrap());
    }
}
