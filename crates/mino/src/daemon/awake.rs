use std::process::Stdio;
use std::sync::Arc;
use std::time::Duration;

use tokio::process::{Child, Command};

use mino_proto::{MachineSettings, Session, SessionStatus};

use crate::daemon::{Daemon, Log, unix_now_ms};

const AWAKE_FOR_BACKGROUND: Duration = Duration::from_hours(2);

pub async fn keep_awake_while_working(daemon: Arc<Daemon>) {
    let mut sessions = daemon.sessions.subscribe();
    let mut settings = daemon.machine.subscribe();
    let mut holder: Option<Child> = None;
    loop {
        let need = need_of(
            *settings.borrow_and_update(),
            &sessions.borrow_and_update(),
            unix_now_ms(),
        );
        if need == Need::None {
            holder = None;
        } else if holder.is_none() {
            holder = hold(&daemon.log);
        }
        tokio::select! {
            changed = sessions.changed() => if changed.is_err() { return },
            changed = settings.changed() => if changed.is_err() { return },
            () = need.lapsed() => {}
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Need {
    None,
    Working,
    Background(Duration),
}

impl Need {
    async fn lapsed(self) {
        match self {
            Self::None | Self::Working => std::future::pending().await,
            Self::Background(left) => tokio::time::sleep(left).await,
        }
    }
}

fn need_of(settings: MachineSettings, sessions: &[Session], now_ms: u64) -> Need {
    if !settings.keep_awake {
        return Need::None;
    }
    let mut statuses = sessions.iter().map(|session| session.status);
    if statuses.any(|status| status == SessionStatus::Working) {
        return Need::Working;
    }
    sessions
        .iter()
        .flat_map(|session| &session.background)
        .map(|task| Duration::from_millis(now_ms.saturating_sub(task.started_at_ms)))
        .min()
        .and_then(|age| AWAKE_FOR_BACKGROUND.checked_sub(age))
        .filter(|left| !left.is_zero())
        .map_or(Need::None, Need::Background)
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
    use mino_proto::{Agent, BackgroundTask, ModelChoice};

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
            background: Vec::new(),
            delay: None,
            context: None,
        }
    }

    fn in_background(started_at_ms: u64) -> Session {
        Session {
            background: vec![BackgroundTask {
                id: "b1".into(),
                title: "bun run dev".into(),
                started_at_ms,
                entry: None,
                subagent: None,
            }],
            ..session(SessionStatus::Idle)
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
        assert_eq!(need_of(on, &working, 0), Need::Working);
        assert_eq!(need_of(on, &waiting, 0), Need::None);
        assert_eq!(need_of(off, &working, 0), Need::None);
    }

    #[test]
    fn a_background_task_keeps_the_computer_awake_for_two_hours() {
        let on = MachineSettings {
            keep_awake: true,
            start_at_login: false,
        };
        let minute_ms = 60 * 1000;
        let sessions = [in_background(0), in_background(minute_ms)];
        assert_eq!(
            need_of(on, &sessions, 61 * minute_ms),
            Need::Background(Duration::from_hours(1))
        );
        assert_eq!(need_of(on, &sessions, 121 * minute_ms), Need::None);
    }
}
