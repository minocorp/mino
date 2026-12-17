use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

use anyhow::{Context, Result, bail};

use mino_client::{Connection, Endpoint, Error, Notifications, Paths, VERSION};
use mino_proto::Peer;

use crate::daemon;

const START_TIMEOUT: Duration = Duration::from_secs(5);
const RETRY_INTERVAL: Duration = Duration::from_millis(50);

pub async fn open(endpoint: Endpoint, paths: &Paths) -> Result<(Connection, Notifications), Error> {
    let client = Peer {
        name: "mino-cli".into(),
        version: VERSION.into(),
    };
    Connection::open(endpoint, paths, client).await
}

pub async fn open_or_spawn(paths: &Paths) -> Result<(Connection, Notifications)> {
    match open(Endpoint::Local, paths).await {
        Ok(opened) => return Ok(opened),
        Err(Error::Unreachable(_)) => {}
        Err(err) => return Err(err.into()),
    }
    spawn_daemon()?;
    wait_until_reachable(paths).await
}

pub async fn wait_until_reachable(paths: &Paths) -> Result<(Connection, Notifications)> {
    let deadline = Instant::now() + START_TIMEOUT;
    loop {
        match open(Endpoint::Local, paths).await {
            Ok(opened) => return Ok(opened),
            Err(Error::Unreachable(_)) if Instant::now() < deadline => {
                tokio::time::sleep(RETRY_INTERVAL).await;
            }
            Err(Error::Unreachable(_)) => bail!(
                "daemon did not start in time, see {}",
                paths.log_file().display()
            ),
            Err(err) => return Err(err.into()),
        }
    }
}

pub async fn wait_until_stopped(paths: &Paths) -> Result<()> {
    let deadline = Instant::now() + START_TIMEOUT;
    while open(Endpoint::Local, paths).await.is_ok() {
        if deadline < Instant::now() {
            bail!("daemon did not stop in time");
        }
        tokio::time::sleep(RETRY_INTERVAL).await;
    }
    Ok(())
}

pub fn spawn_daemon() -> Result<()> {
    let mut cmd = Command::new(daemon::executable()?);
    cmd.stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    detach_from_terminal(&mut cmd);
    cmd.spawn().context("failed to start mino-daemon")?;
    Ok(())
}

#[cfg(unix)]
fn detach_from_terminal(cmd: &mut Command) {
    use std::os::unix::process::CommandExt;
    cmd.process_group(0);
}

#[cfg(windows)]
fn detach_from_terminal(cmd: &mut Command) {
    use std::os::windows::process::CommandExt;
    const DETACHED_PROCESS: u32 = 0x0000_0008;
    const CREATE_NEW_PROCESS_GROUP: u32 = 0x0000_0200;
    cmd.creation_flags(DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP);
}
