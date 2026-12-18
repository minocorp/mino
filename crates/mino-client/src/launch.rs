use std::io;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

use mino_proto::Peer;

use crate::connection::{Connection, Notifications};
use crate::endpoint::Endpoint;
use crate::error::Error;
use crate::paths::Paths;

pub const DAEMON_NAME: &str = "mino-daemon";

const START_TIMEOUT: Duration = Duration::from_secs(5);
const RETRY_INTERVAL: Duration = Duration::from_millis(50);

pub fn daemon_executable() -> io::Result<PathBuf> {
    let current = std::env::current_exe()?;
    let name = format!("{DAEMON_NAME}{}", std::env::consts::EXE_SUFFIX);
    Ok(current.with_file_name(name))
}

pub fn spawn_daemon(executable: &Path) -> Result<(), Error> {
    let mut command = Command::new(executable);
    command
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    detach(&mut command);
    command.spawn().map(drop).map_err(Error::Spawn)
}

pub async fn open_or_spawn(
    paths: &Paths,
    client: &Peer,
) -> Result<(Connection, Notifications), Error> {
    match Connection::open(Endpoint::Local, paths, client.clone()).await {
        Err(Error::Unreachable(_)) => {}
        opened => return opened,
    }
    spawn_daemon(&daemon_executable().map_err(Error::Spawn)?)?;
    wait_until_reachable(paths, client).await
}

pub async fn wait_until_reachable(
    paths: &Paths,
    client: &Peer,
) -> Result<(Connection, Notifications), Error> {
    let deadline = Instant::now() + START_TIMEOUT;
    loop {
        match Connection::open(Endpoint::Local, paths, client.clone()).await {
            Err(Error::Unreachable(_)) if Instant::now() < deadline => {
                tokio::time::sleep(RETRY_INTERVAL).await;
            }
            Err(Error::Unreachable(_)) => return Err(Error::StartTimeout),
            opened => return opened,
        }
    }
}

pub async fn wait_until_stopped(paths: &Paths, client: &Peer) -> Result<(), Error> {
    let deadline = Instant::now() + START_TIMEOUT;
    while Connection::open(Endpoint::Local, paths, client.clone())
        .await
        .is_ok()
    {
        if deadline < Instant::now() {
            return Err(Error::StopTimeout);
        }
        tokio::time::sleep(RETRY_INTERVAL).await;
    }
    Ok(())
}

#[cfg(unix)]
fn detach(command: &mut Command) {
    use std::os::unix::process::CommandExt;
    command.process_group(0);
}

#[cfg(windows)]
fn detach(command: &mut Command) {
    use std::os::windows::process::CommandExt;
    const DETACHED_PROCESS: u32 = 0x0000_0008;
    const CREATE_NEW_PROCESS_GROUP: u32 = 0x0000_0200;
    command.creation_flags(DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP);
}
