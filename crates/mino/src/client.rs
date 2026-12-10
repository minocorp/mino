use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

use anyhow::{Context, Result, bail};
use interprocess::local_socket::tokio::{Stream, prelude::*};
use serde::de::DeserializeOwned;
use serde_json::Value;
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};

use mino_core::VERSION;
use mino_proto::{
    Call, InitializeParams, InitializeResult, PROTOCOL_VERSION, Peer, Request, Response,
};

use crate::paths::Paths;

const SPAWN_TIMEOUT: Duration = Duration::from_secs(3);
const RETRY_INTERVAL: Duration = Duration::from_millis(50);

#[derive(Debug)]
pub struct Client {
    conn: BufReader<Stream>,
    next_id: u64,
}

impl Client {
    pub async fn connect(paths: &Paths) -> Result<Option<Self>> {
        let Ok(conn) = Stream::connect(paths.socket_name()?).await else {
            return Ok(None);
        };
        let mut client = Self {
            conn: BufReader::new(conn),
            next_id: 1,
        };
        let client_peer = Peer {
            name: "mino-cli".into(),
            version: VERSION.into(),
        };
        let params = InitializeParams {
            protocol: PROTOCOL_VERSION,
            client: client_peer,
        };
        let _: InitializeResult = client.call(Call::Initialize(params)).await?;
        Ok(Some(client))
    }

    pub async fn connect_or_spawn(paths: &Paths) -> Result<Self> {
        if let Some(client) = Self::connect(paths).await? {
            return Ok(client);
        }
        spawn_daemon(paths)?;
        let deadline = Instant::now() + SPAWN_TIMEOUT;
        loop {
            if let Some(client) = Self::connect(paths).await? {
                return Ok(client);
            }
            if deadline < Instant::now() {
                bail!(
                    "daemon did not start in time, see {}",
                    paths.log_file().display()
                );
            }
            tokio::time::sleep(RETRY_INTERVAL).await;
        }
    }

    pub async fn wait_until_stopped(paths: &Paths) -> Result<()> {
        let deadline = Instant::now() + SPAWN_TIMEOUT;
        while Self::connect(paths).await?.is_some() {
            if deadline < Instant::now() {
                bail!("daemon did not stop in time");
            }
            tokio::time::sleep(RETRY_INTERVAL).await;
        }
        Ok(())
    }

    pub async fn call_raw(&mut self, request: Value) -> Result<Value> {
        let mut out = serde_json::to_vec(&request)?;
        out.push(b'\n');
        self.conn.get_mut().write_all(&out).await?;

        let mut line = String::new();
        if self.conn.read_line(&mut line).await? == 0 {
            bail!("daemon closed the connection");
        }
        let response: Value = serde_json::from_str(&line).context("invalid daemon response")?;
        Ok(response)
    }

    pub async fn call<T: DeserializeOwned>(&mut self, call: Call) -> Result<T> {
        let id = self.next_id;
        self.next_id += 1;
        let mut out = serde_json::to_vec(&Request { id, call })?;
        out.push(b'\n');
        self.conn.get_mut().write_all(&out).await?;

        let mut line = String::new();
        if self.conn.read_line(&mut line).await? == 0 {
            bail!("daemon closed the connection");
        }
        let response: Response = serde_json::from_str(&line).context("invalid daemon response")?;
        if let Some(err) = response.error {
            return Err(err.into());
        }
        Ok(serde_json::from_value(response.result.unwrap_or_default())?)
    }
}

fn spawn_daemon(paths: &Paths) -> Result<()> {
    paths.ensure_dirs()?;
    let log = std::fs::File::options()
        .create(true)
        .append(true)
        .open(paths.log_file())
        .context("failed to open daemon log")?;

    let mut cmd = Command::new(std::env::current_exe()?);
    cmd.arg("daemon")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(log);
    detach_from_terminal(&mut cmd);
    cmd.spawn().context("failed to start daemon")?;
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
