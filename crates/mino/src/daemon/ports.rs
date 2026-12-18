use std::process::Stdio;
use std::time::Duration;

use tokio::process::Command;

const LOOKUP_TIMEOUT: Duration = Duration::from_secs(2);

#[derive(Debug, PartialEq, Eq)]
pub struct Process {
    pub name: String,
    pub pid: u32,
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
    let own = std::process::id();
    listeners(&String::from_utf8_lossy(&output.stdout))
        .into_iter()
        .find(|process| process.pid != own)
}

fn listeners(output: &str) -> Vec<Process> {
    let mut processes = Vec::new();
    let mut pid = None;
    for line in output.lines() {
        if let Some(value) = line.strip_prefix('p') {
            pid = value.parse().ok();
        } else if let Some(name) = line.strip_prefix('c').filter(|name| !name.is_empty())
            && let Some(pid) = pid.take()
        {
            processes.push(Process {
                name: name.to_owned(),
                pid,
            });
        }
    }
    processes
}

#[cfg(unix)]
fn lookup(port: u16) -> Command {
    let mut cmd = Command::new("lsof");
    cmd.args([
        "-nP",
        "+c",
        "0",
        "-Fpc",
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
        let output = "p20385\ncmino-daemon\nf13\nf14\np311\nc\np2643\ncOrbStack Helper\nf9\n";
        assert_eq!(
            listeners(output),
            vec![
                Process {
                    name: "mino-daemon".into(),
                    pid: 20385,
                },
                Process {
                    name: "OrbStack Helper".into(),
                    pid: 2643,
                },
            ]
        );
    }
}
