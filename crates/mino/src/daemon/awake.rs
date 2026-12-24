use std::process::Stdio;
use std::sync::Arc;

use tokio::process::{Child, Command};

use mino_proto::{MachineSettings, Session, SessionStatus};

use crate::daemon::{Daemon, Log};

pub async fn keep_awake_while_working(daemon: Arc<Daemon>) {
    let mut sessions = daemon.sessions.subscribe();
    let mut settings = daemon.machine.subscribe();
    let mut holder: Option<Child> = None;
    loop {
        let is_wanted = is_wanted(*settings.borrow_and_update(), &sessions.borrow_and_update());
        if is_wanted && holder.is_none() {
            holder = hold(&daemon.log);
        } else if !is_wanted {
            holder = None;
        }
        tokio::select! {
            changed = sessions.changed() => if changed.is_err() { return },
            changed = settings.changed() => if changed.is_err() { return },
        }
    }
}

fn is_wanted(settings: MachineSettings, sessions: &[Session]) -> bool {
    settings.keep_awake
        && sessions
            .iter()
            .any(|session| session.status == SessionStatus::Working)
}

fn hold(log: &Log) -> Option<Child> {
    let spawned = holder(std::process::id())
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .kill_on_drop(true)
        .spawn();
    spawned
        .inspect_err(|err| log.line(format_args!("failed to keep the computer awake: {err}")))
        .ok()
}

#[cfg(target_os = "macos")]
fn holder(pid: u32) -> Command {
    let mut cmd = Command::new("/usr/bin/caffeinate");
    cmd.args(["-i", "-w", &pid.to_string()]);
    cmd
}

#[cfg(all(unix, not(target_os = "macos")))]
fn holder(pid: u32) -> Command {
    let mut cmd = Command::new("systemd-inhibit");
    cmd.args([
        "--what=idle:sleep",
        "--who=Mino",
        "--why=An agent is working",
        "--mode=block",
        "tail",
        &format!("--pid={pid}"),
        "-f",
        "/dev/null",
    ]);
    cmd
}

#[cfg(windows)]
fn holder(pid: u32) -> Command {
    crate::daemon::powershell(&format!(
        "$power = Add-Type -Name Power -Namespace Mino -PassThru -MemberDefinition '[DllImport(\"kernel32.dll\")] public static extern uint SetThreadExecutionState(uint flags);'\n[void]$power::SetThreadExecutionState(2147483649)\nWait-Process -Id {pid}"
    ))
}

#[cfg(test)]
mod tests {
    use mino_proto::{Agent, ModelChoice};

    use super::*;

    fn session(status: SessionStatus) -> Session {
        Session {
            id: "s1".into(),
            title: "Fix it".into(),
            choice: ModelChoice {
                agent: Agent::Claude,
                model: "default".into(),
                effort: None,
            },
            project: None,
            worktree_branch: None,
            pull_request: None,
            status,
            is_unread: false,
            is_archived: false,
            is_archive_suggested: false,
            is_pinned: false,
            queued: Vec::new(),
            updated_at_ms: 0,
            working_since_ms: None,
            latest: None,
        }
    }

    #[test]
    fn computers_stay_awake_only_while_an_agent_works() {
        let on = MachineSettings {
            keep_awake: true,
            start_at_login: false,
        };
        let off = MachineSettings {
            keep_awake: false,
            ..on
        };
        let working = [
            session(SessionStatus::Idle),
            session(SessionStatus::Working),
        ];
        let waiting = [session(SessionStatus::Question)];
        assert!(is_wanted(on, &working));
        assert!(!is_wanted(on, &waiting));
        assert!(!is_wanted(off, &working));
    }
}
