use anyhow::{Context, Result};

use mino_client::{Connection, Endpoint, Error, Notifications, Paths, VERSION};
use mino_proto::Peer;

pub async fn open(endpoint: Endpoint, paths: &Paths) -> Result<(Connection, Notifications), Error> {
    Connection::open(endpoint, paths, peer()).await
}

pub async fn open_or_spawn(paths: &Paths) -> Result<(Connection, Notifications)> {
    mino_client::open_or_spawn(paths, &peer())
        .await
        .with_context(|| format!("see {}", paths.log_file().display()))
}

pub async fn wait_until_reachable(paths: &Paths) -> Result<(Connection, Notifications)> {
    mino_client::wait_until_reachable(paths, &peer())
        .await
        .with_context(|| format!("see {}", paths.log_file().display()))
}

pub async fn wait_until_stopped(paths: &Paths) -> Result<()> {
    Ok(mino_client::wait_until_stopped(paths, &peer()).await?)
}

pub fn spawn_daemon() -> Result<()> {
    Ok(mino_client::spawn_daemon(
        &mino_client::daemon_executable()?
    )?)
}

fn peer() -> Peer {
    Peer {
        name: "mino-cli".into(),
        version: VERSION.into(),
    }
}
