use std::path::PathBuf;
use std::process::{Child, Command, ExitStatus, Stdio};
use std::time::{Duration, Instant};

use serde_json::Value;

use mino_client::{Connection, Endpoint, Error, Notifications, Paths};
use mino_proto::{DaemonStatus, DaemonStop, EVENT, Event, Peer, Subscribe, SubscribeParams, Topic};

const TIMEOUT: Duration = Duration::from_secs(10);
const RETRY_INTERVAL: Duration = Duration::from_millis(50);

struct Daemon {
    paths: Paths,
    process: Child,
}

impl Daemon {
    fn start(name: &str) -> Self {
        let home = scratch_home(name);
        let process = Command::new(env!("CARGO_BIN_EXE_mino-daemon"))
            .env("MINO_HOME", &home)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .expect("mino-daemon starts");
        Self {
            paths: Paths::at(home),
            process,
        }
    }

    async fn connect(&self) -> (Connection, Notifications) {
        let deadline = Instant::now() + TIMEOUT;
        let client = Peer {
            name: "integration-test".into(),
            version: "0".into(),
        };
        loop {
            match Connection::open(Endpoint::Local, &self.paths, client.clone()).await {
                Ok(opened) => return opened,
                Err(Error::Unreachable(_)) if Instant::now() < deadline => {
                    tokio::time::sleep(RETRY_INTERVAL).await;
                }
                Err(err) => panic!("failed to connect to the daemon: {err}"),
            }
        }
    }

    async fn wait_for_exit(&mut self) -> ExitStatus {
        let deadline = Instant::now() + TIMEOUT;
        loop {
            if let Some(status) = self
                .process
                .try_wait()
                .expect("daemon process can be polled")
            {
                return status;
            }
            assert!(Instant::now() < deadline, "daemon did not exit in time");
            tokio::time::sleep(RETRY_INTERVAL).await;
        }
    }
}

impl Drop for Daemon {
    fn drop(&mut self) {
        let _ = self.process.kill();
        let _ = self.process.wait();
        let _ = std::fs::remove_dir_all(&self.paths.data);
    }
}

fn scratch_home(name: &str) -> PathBuf {
    let home = std::env::temp_dir().join(format!("mino-it-{}-{name}", std::process::id()));
    let _ = std::fs::remove_dir_all(&home);
    home
}

async fn next_client_count(notifications: &mut Notifications) -> u64 {
    let notification = tokio::time::timeout(TIMEOUT, notifications.recv())
        .await
        .expect("daemon sent an event in time")
        .expect("connection is open");
    assert_eq!(notification.method, EVENT);
    let event: Event = serde_json::from_value(notification.params).expect("event parses");
    client_count(&event.value)
}

fn client_count(status: &Value) -> u64 {
    status["clients"]
        .as_u64()
        .expect("status has a client count")
}

#[tokio::test]
async fn status_counts_connected_clients() {
    let daemon = Daemon::start("status");
    let (_first, _) = daemon.connect().await;
    let (second, _) = daemon.connect().await;
    let status = second.request::<DaemonStatus>(&()).await.unwrap();
    assert_eq!(status.clients, 2);
    assert_eq!(status.version, mino_client::VERSION);
}

#[tokio::test]
async fn subscribers_see_clients_come_and_go() {
    let daemon = Daemon::start("subscribe");
    let (watcher, mut notifications) = daemon.connect().await;
    let params = SubscribeParams {
        topic: Topic::Daemon,
    };
    let subscribed = watcher.request::<Subscribe>(&params).await.unwrap();
    assert_eq!(client_count(&subscribed.value), 1);

    let (other, _) = daemon.connect().await;
    assert_eq!(next_client_count(&mut notifications).await, 2);
    drop(other);
    assert_eq!(next_client_count(&mut notifications).await, 1);
}

#[tokio::test]
async fn stop_ends_the_daemon_process() {
    let mut daemon = Daemon::start("stop");
    let (connection, _) = daemon.connect().await;
    connection.request::<DaemonStop>(&()).await.unwrap();
    assert!(daemon.wait_for_exit().await.success());
}

#[cfg(unix)]
#[tokio::test]
async fn a_termination_signal_stops_the_daemon_cleanly() {
    let mut daemon = Daemon::start("terminated");
    let _connection = daemon.connect().await;
    let pid = rustix::process::Pid::from_child(&daemon.process);
    rustix::process::kill_process(pid, rustix::process::Signal::TERM).unwrap();
    assert!(daemon.wait_for_exit().await.success());
}

#[tokio::test]
async fn second_daemon_exits_quietly() {
    let daemon = Daemon::start("second");
    let _connection = daemon.connect().await;
    let second = Command::new(env!("CARGO_BIN_EXE_mino-daemon"))
        .env("MINO_HOME", &daemon.paths.data)
        .status()
        .expect("second mino-daemon runs");
    assert!(second.success());
}

#[test]
fn cli_reports_a_missing_daemon() {
    let home = scratch_home("cli");
    let output = Command::new(env!("CARGO_BIN_EXE_mino"))
        .arg("status")
        .env("MINO_HOME", &home)
        .output()
        .expect("mino runs");
    assert_eq!(output.status.code(), Some(3));
    assert_eq!(
        String::from_utf8_lossy(&output.stdout).trim(),
        "daemon is not running"
    );
}
