//! Child processes Pebble Agents starts: each leads its own process group, so stopping
//! one also stops everything it started, and a Stop can always find it by id.

use std::collections::HashMap;
use std::process::{Child, Command};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

/// Make the command lead its own process group. Everything below signals groups.
pub fn own_group(cmd: &mut Command) {
    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        cmd.process_group(0);
    }
    #[cfg(not(unix))]
    let _ = cmd;
}

/// Where a command with a caller-supplied id is, so Stop can always reach it.
///
/// A Stop can land before the process exists: the first command after launch
/// waits on the login-shell environment capture, and a quick Stop raced it and
/// was dropped, leaving the command to run to completion. An early Stop is
/// therefore recorded and applied the moment the process is spawned.
enum Slot {
    /// Requested, not spawned yet.
    Starting,
    /// Running; pid of the process-group leader (the shell), whose whole group is signalled.
    Running(u32),
    /// Stopped before it was spawned.
    Cancelled,
}

fn running() -> &'static Mutex<HashMap<String, Slot>> {
    static RUNNING: OnceLock<Mutex<HashMap<String, Slot>>> = OnceLock::new();
    RUNNING.get_or_init(Default::default)
}

/// Makes a process reachable by `shell_cancel` for as long as this value lives.
/// Without an id every method is a no-op.
pub struct Tracked(Option<String>);

impl Tracked {
    /// `None` when Stop got here first.
    pub fn start(id: Option<String>) -> Option<Self> {
        if let Some(id) = &id {
            let mut slots = running().lock().unwrap();
            if matches!(slots.get(id), Some(Slot::Cancelled)) {
                slots.remove(id);
                return None;
            }
            slots.insert(id.clone(), Slot::Starting);
        }
        Some(Self(id))
    }

    /// The process exists now; a Stop that landed meanwhile ends it at once.
    pub fn spawned(&self, pid: u32) {
        let Some(id) = &self.0 else { return };
        let mut slots = running().lock().unwrap();
        if matches!(slots.get(id), Some(Slot::Cancelled)) {
            kill_group(pid);
        } else {
            slots.insert(id.clone(), Slot::Running(pid));
        }
    }

    pub fn cancelled(&self) -> bool {
        self.0
            .as_ref()
            .is_some_and(|id| matches!(running().lock().unwrap().get(id), Some(Slot::Cancelled)))
    }
}

impl Drop for Tracked {
    fn drop(&mut self) {
        if let Some(id) = &self.0 {
            running().lock().unwrap().remove(id);
        }
    }
}

/// Signal a command's whole process group: TERM now, KILL if still alive after 2s.
pub fn kill_group(pid: u32) {
    #[cfg(unix)]
    {
        // `--` before the negative id: macOS's kill reads `-<pid>` as a
        // process group either way, but Linux's takes it for an option and
        // fails, so Stop silently did nothing there.
        let _ = Command::new("kill").args(["-TERM", "--", &format!("-{pid}")]).status();
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_secs(2));
            let _ = Command::new("kill").args(["-KILL", "--", &format!("-{pid}")]).status();
        });
    }
    #[cfg(windows)]
    {
        let _ = Command::new("taskkill")
            .args(["/T", "/F", "/PID", &pid.to_string()])
            .status();
    }
}

/// End a tracked process. Recorded even when nothing is spawned yet, or the
/// call that will spawn it hasn't arrived.
pub fn cancel(id: String) {
    if let Some(Slot::Running(pid)) = running().lock().unwrap().insert(id, Slot::Cancelled) {
        kill_group(pid);
    }
}

/// Stop a CLI run so that nothing it started outlives it. The CLI is spawned in
/// its own process group (`own_group`), and the Bash tool's
/// shells run in theirs — so signal the whole group, not just the CLI pid, or
/// whatever was cancelled keeps running. SIGTERM first, SIGKILL after a grace
/// period. Runs off-thread: never blocks a command.
///
/// The group is only signalled while the leader is still alive: once it has
/// exited its pid (and so the group id) can be recycled, and `kill -- -<pid>`
/// would then hit an unrelated process group.
pub fn stop_child(child: Child) {
    let mut child = child;
    std::thread::spawn(move || stop_group(&mut child));
}

/// The body of `stop_child`, for callers that need the process gone on return.
pub fn stop_group(child: &mut Child) {
    {
        #[cfg(unix)]
        {
            let group = format!("-{}", child.id());
            // Negative pid = the process group led by the child.
            if child.try_wait().ok().flatten().is_none() {
                let _ = Command::new("kill").args(["-TERM", "--", &group]).status();
            }
            let deadline = Instant::now() + Duration::from_secs(3);
            while Instant::now() < deadline {
                if let Ok(Some(_)) = child.try_wait() {
                    return;
                }
                std::thread::sleep(Duration::from_millis(100));
            }
            // Still alive: the group is still ours, so escalate on it.
            let _ = Command::new("kill").args(["-KILL", "--", &group]).status();
        }
        let _ = child.kill();
        let _ = child.wait();
    }
}

#[cfg(test)]
pub fn is_tracked(id: &str) -> bool {
    running().lock().unwrap().contains_key(id)
}
