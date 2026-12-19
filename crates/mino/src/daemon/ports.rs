use std::process::Stdio;
use std::time::Duration;

use tokio::process::Command;

const LOOKUP_TIMEOUT: Duration = Duration::from_secs(2);

#[derive(Debug, PartialEq, Eq)]
pub struct Process {
    pub name: String,
    pub pid: u32,
}

#[derive(Debug, PartialEq, Eq)]
struct Listener {
    process: Process,
    parent: Option<u32>,
}

pub async fn listener(port: u16) -> Option<Process> {
    let running = lookup(port)
        .stdin(Stdio::null())
        .stderr(Stdio::null())
        .kill_on_drop(true)
        .output();
    let output = tokio::time::timeout(LOOKUP_TIMEOUT, running)
        .await
        .ok()?
        .ok()?;
    other_listener(&String::from_utf8_lossy(&output.stdout), std::process::id())
}

fn other_listener(output: &str, own: u32) -> Option<Process> {
    listeners(output)
        .into_iter()
        .find(|listener| listener.process.pid != own && listener.parent != Some(own))
        .map(|listener| listener.process)
}

fn listeners(output: &str) -> Vec<Listener> {
    let mut listeners = Vec::new();
    let mut pid = None;
    let mut parent = None;
    for line in output.lines() {
        if let Some(value) = line.strip_prefix('p') {
            pid = value.parse().ok();
            parent = None;
        } else if let Some(value) = line.strip_prefix('R') {
            parent = value.parse().ok();
        } else if let Some(name) = line.strip_prefix('c').filter(|name| !name.is_empty())
            && let Some(pid) = pid.take()
        {
            listeners.push(Listener {
                process: Process {
                    name: name.to_owned(),
                    pid,
                },
                parent,
            });
        }
    }
    listeners
}

#[cfg(unix)]
fn lookup(port: u16) -> Command {
    let mut cmd = Command::new("lsof");
    cmd.args([
        "-nP",
        "+c",
        "0",
        "-FpcR",
        "-sTCP:LISTEN",
        &format!("-iTCP:{port}"),
    ]);
    cmd
}

#[cfg(windows)]
fn lookup(port: u16) -> Command {
    crate::daemon::powershell(&format!(
        "Get-NetTCPConnection -LocalPort {port} -State Listen -ErrorAction SilentlyContinue | ForEach-Object {{ \"p$($_.OwningProcess)\"; \"c$((Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue).ProcessName)\" }}"
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn listeners_are_read_from_process_fields() {
        let output =
            "p20385\nR1\ncmino-daemon\nf13\nf14\np311\nR1\nc\np2643\ncOrbStack Helper\nf9\n";
        assert_eq!(
            listeners(output),
            vec![
                Listener {
                    process: Process {
                        name: "mino-daemon".into(),
                        pid: 20385,
                    },
                    parent: Some(1),
                },
                Listener {
                    process: Process {
                        name: "OrbStack Helper".into(),
                        pid: 2643,
                    },
                    parent: None,
                },
            ]
        );
    }

    #[test]
    fn this_process_and_its_children_are_not_other_listeners() {
        let ours = "p500\nR1\ncmino-daemon\nf3\np501\nR500\ncmino-daemon\nf3\n";
        assert_eq!(other_listener(ours, 500), None);
        let output = format!("{ours}p2643\nR1\ncOrbStack Helper\nf9\n");
        assert_eq!(
            other_listener(&output, 500),
            Some(Process {
                name: "OrbStack Helper".into(),
                pid: 2643,
            })
        );
    }
}
