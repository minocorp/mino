use std::collections::HashMap;
use std::net::{IpAddr, SocketAddr};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::Duration;
use std::{fmt, io};

use tokio::io::{AsyncRead, AsyncWrite, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::OwnedMutexGuard;
use tokio::task::{JoinHandle, JoinSet};

use mino_client::DAEMON_NAME;
use mino_proto::{
    Endpoint, Host, Response, RpcError, TailscaleEnableParams, TailscaleState, TailscaleStatus,
};

use crate::daemon::Daemon;
use crate::daemon::connection::{self, Principal};
use crate::daemon::ports::{self, Process};
use crate::daemon::settings::Serving;
use crate::daemon::stored;
use crate::daemon::tailscale::{Node, Snapshot, Whois};

const RECONCILE_INTERVAL: Duration = Duration::from_secs(30);
const WHOIS_TIMEOUT: Duration = Duration::from_secs(2);
const PROBE_TIMEOUT: Duration = Duration::from_secs(1);
const ACCEPT_BACKOFF: Duration = Duration::from_millis(100);
const BIND_ATTEMPTS: u32 = 10;
const STARTING_CHILD_HOLDS_PORT: Duration = Duration::from_millis(50);

#[derive(Debug, Default)]
pub struct Listeners {
    tasks: Vec<JoinHandle<()>>,
    own: Vec<IpAddr>,
    owners: Vec<String>,
    status: TailscaleStatus,
}

#[derive(Debug, Default)]
pub struct WhoisGate(Mutex<HashMap<IpAddr, Arc<tokio::sync::Mutex<()>>>>);

pub async fn supervise(daemon: Arc<Daemon>) {
    loop {
        reconcile(&daemon).await;
        tokio::time::sleep(RECONCILE_INTERVAL).await;
    }
}

pub async fn stop(daemon: &Daemon) {
    daemon.listeners.lock().await.stop().await;
}

pub async fn enable(
    daemon: &Arc<Daemon>,
    params: TailscaleEnableParams,
) -> Result<TailscaleStatus, RpcError> {
    let owners = match params.owners {
        Some(owners) => owners,
        None => vec![
            daemon
                .tailscale
                .status()
                .await
                .map_err(|err| internal(&err))?
                .login,
        ],
    };
    if owners.is_empty() {
        return Err(RpcError::new(
            RpcError::INVALID_PARAMS,
            "owners must not be empty",
        ));
    }
    save_serving(daemon, Some(Serving { owners })).await?;
    Ok(reconcile(daemon).await)
}

pub async fn disable(daemon: &Arc<Daemon>) -> Result<TailscaleStatus, RpcError> {
    save_serving(daemon, None).await?;
    Ok(reconcile(daemon).await)
}

pub async fn hosts(daemon: &Daemon) -> Result<Vec<Host>, RpcError> {
    let Snapshot { own, peers, .. } = daemon
        .tailscale
        .status()
        .await
        .map_err(|err| internal(&err))?;
    let serving = daemon.status.borrow().tailscale.addresses.clone();
    let candidates = candidates(&own, peers);
    let answering = probe(&candidates, daemon.options.tailnet_port).await;

    let mut hosts = vec![Host {
        is_self: true,
        ..host(own, serving)
    }];
    let mut others: Vec<Host> = candidates
        .into_iter()
        .zip(answering)
        .filter(|(_, addresses)| !addresses.is_empty())
        .map(|(node, addresses)| host(node, addresses))
        .collect();
    others.sort_by(|left, right| left.name.cmp(&right.name));
    hosts.extend(others);
    Ok(hosts)
}

impl Listeners {
    async fn stop(&mut self) {
        for task in self.tasks.drain(..) {
            task.abort();
            let _ = task.await;
        }
        self.own.clear();
        self.owners.clear();
        self.status = TailscaleStatus::default();
    }

    fn is_serving(&self, own: &[IpAddr], owners: &[String]) -> bool {
        !self.tasks.is_empty()
            && self.own == own
            && self.owners == owners
            && self.tasks.iter().all(|task| !task.is_finished())
    }
}

impl WhoisGate {
    async fn turn(&self, peer: IpAddr) -> OwnedMutexGuard<()> {
        let lane = {
            let mut lanes = self.0.lock().unwrap_or_else(PoisonError::into_inner);
            Arc::clone(lanes.entry(peer).or_default())
        };
        lane.lock_owned().await
    }
}

#[derive(Debug, PartialEq, Eq)]
enum Rejection {
    SelfConnection,
    Unidentified(String),
    Tagged(String),
    NotOwner(String),
}

impl fmt::Display for Rejection {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::SelfConnection => {
                f.write_str("connections from this machine must use the local socket")
            }
            Self::Unidentified(reason) => write!(f, "could not identify the peer: {reason}"),
            Self::Tagged(node) => write!(f, "tagged device {node} has no owner"),
            Self::NotOwner(login) => write!(f, "{login} is not an owner of this machine"),
        }
    }
}

async fn reconcile(daemon: &Arc<Daemon>) -> TailscaleStatus {
    let mut listeners = daemon.listeners.lock().await;
    let serving = daemon.settings.lock().await.tailscale.clone();
    let status = match serving {
        None => {
            listeners.stop().await;
            TailscaleStatus::default()
        }
        Some(Serving { owners }) => match daemon.tailscale.status().await {
            Ok(snapshot) => listen(daemon, &mut listeners, snapshot.own.addresses, owners).await,
            Err(err) => {
                listeners.stop().await;
                unavailable(owners, format!("{err:#}"))
            }
        },
    };
    let changed = daemon.status.send_if_modified(|current| {
        let changed = current.tailscale != status;
        current.tailscale.clone_from(&status);
        changed
    });
    if changed {
        daemon
            .log
            .line(format_args!("tailscale {}", describe(&status)));
    }
    status
}

async fn listen(
    daemon: &Arc<Daemon>,
    listeners: &mut Listeners,
    own: Vec<IpAddr>,
    owners: Vec<String>,
) -> TailscaleStatus {
    if listeners.is_serving(&own, &owners) {
        return listeners.status.clone();
    }
    listeners.stop().await;
    if own.is_empty() {
        return unavailable(owners, "tailscale gave this machine no addresses".into());
    }
    let shared_own: Arc<[IpAddr]> = own.clone().into();
    let port = daemon.options.tailnet_port;
    let mut addresses = Vec::new();
    let mut failures = Vec::new();
    for &address in &own {
        match bind(address, port).await {
            Ok(listener) => {
                addresses.push(address);
                let task = accept(listener, Arc::clone(&shared_own), Arc::clone(daemon));
                listeners.tasks.push(tokio::spawn(task));
            }
            Err(err) => failures.push((address, err)),
        }
    }
    let error = bind_failure(&failures, port).await;
    let status = if addresses.is_empty() {
        unavailable(owners.clone(), error.unwrap_or_default())
    } else {
        TailscaleStatus {
            state: TailscaleState::Serving,
            owners: owners.clone(),
            addresses,
            error,
        }
    };
    listeners.own = own;
    listeners.owners = owners;
    listeners.status.clone_from(&status);
    status
}

async fn bind(address: IpAddr, port: u16) -> io::Result<TcpListener> {
    for _ in 1..BIND_ATTEMPTS {
        match TcpListener::bind((address, port)).await {
            Err(err) if err.kind() == io::ErrorKind::AddrInUse => {
                tokio::time::sleep(STARTING_CHILD_HOLDS_PORT).await;
            }
            bound => return bound,
        }
    }
    TcpListener::bind((address, port)).await
}

async fn accept(listener: TcpListener, own: Arc<[IpAddr]>, daemon: Arc<Daemon>) {
    let mut connections = JoinSet::new();
    loop {
        tokio::select! {
            accepted = listener.accept() => match accepted {
                Ok((stream, peer)) => {
                    let _ = stream.set_nodelay(true);
                    connections.spawn(serve_peer(stream, peer, Arc::clone(&own), Arc::clone(&daemon)));
                }
                Err(err) => {
                    daemon.log.line(format_args!("failed to accept tailnet connection: {err}"));
                    tokio::time::sleep(ACCEPT_BACKOFF).await;
                }
            },
            Some(_) = connections.join_next() => {}
        }
    }
}

async fn serve_peer<S>(stream: S, peer: SocketAddr, own: Arc<[IpAddr]>, daemon: Arc<Daemon>)
where
    S: AsyncRead + AsyncWrite + Unpin + Send + 'static,
{
    match admit(&daemon, peer, &own).await {
        Ok(principal) => connection::serve_auto(stream, principal, daemon).await,
        Err(rejection) => {
            daemon
                .log
                .line(format_args!("rejected {peer}: {rejection}"));
            reject(stream, &rejection).await;
        }
    }
}

async fn admit(daemon: &Daemon, peer: SocketAddr, own: &[IpAddr]) -> Result<Principal, Rejection> {
    if own.contains(&peer.ip()) {
        return Err(Rejection::SelfConnection);
    }
    let whois = {
        let _turn = daemon.whois.turn(peer.ip()).await;
        tokio::time::timeout(WHOIS_TIMEOUT, daemon.tailscale.whois(peer))
            .await
            .map_err(|_| Rejection::Unidentified("tailscale whois timed out".into()))?
            .map_err(|err| Rejection::Unidentified(format!("{err:#}")))?
    };
    let owners = daemon
        .settings
        .lock()
        .await
        .tailscale
        .as_ref()
        .map_or_default(|serving| serving.owners.clone());
    decide(whois, &owners)
}

fn decide(whois: Whois, owners: &[String]) -> Result<Principal, Rejection> {
    if !whois.tags.is_empty() {
        return Err(Rejection::Tagged(whois.node));
    }
    if !owners.contains(&whois.login) {
        return Err(Rejection::NotOwner(whois.login));
    }
    Ok(Principal::Tailnet {
        login: whois.login,
        node: whois.node,
    })
}

async fn reject<S: AsyncWrite + Unpin>(mut stream: S, rejection: &Rejection) {
    let error = RpcError::new(RpcError::NOT_OWNER, rejection.to_string());
    let mut line = serde_json::to_string(&Response::err(None, error))
        .expect("protocol messages always serialize");
    line.push('\n');
    let _ = stream.write_all(line.as_bytes()).await;
    let _ = stream.shutdown().await;
}

async fn save_serving(daemon: &Daemon, serving: Option<Serving>) -> Result<(), RpcError> {
    let mut settings = daemon.settings.lock().await;
    let mut next = settings.clone();
    next.tailscale = serving;
    stored::save(&daemon.paths.settings_file(), &next)
        .await
        .map_err(|err| internal(&err))?;
    *settings = next;
    Ok(())
}

fn candidates(own: &Node, peers: Vec<Node>) -> Vec<Node> {
    peers
        .into_iter()
        .filter(|peer| peer.is_online && peer.tags.is_empty() && peer.user == own.user)
        .collect()
}

async fn probe(nodes: &[Node], port: u16) -> Vec<Vec<IpAddr>> {
    let mut probes = JoinSet::new();
    for (index, node) in nodes.iter().enumerate() {
        for &address in &node.addresses {
            probes.spawn(async move {
                is_listening(address, port)
                    .await
                    .then_some((index, address))
            });
        }
    }
    let mut answering = vec![Vec::new(); nodes.len()];
    while let Some(probed) = probes.join_next().await {
        if let Ok(Some((index, address))) = probed {
            answering[index].push(address);
        }
    }
    for addresses in &mut answering {
        addresses.sort_unstable();
    }
    answering
}

async fn is_listening(address: IpAddr, port: u16) -> bool {
    let connecting = TcpStream::connect((address, port));
    matches!(
        tokio::time::timeout(PROBE_TIMEOUT, connecting).await,
        Ok(Ok(_))
    )
}

fn host(node: Node, addresses: Vec<IpAddr>) -> Host {
    Host {
        node: node.id,
        name: node.name,
        os: node.os,
        is_self: false,
        endpoints: addresses
            .into_iter()
            .map(|address| Endpoint::Tailnet { address })
            .collect(),
    }
}

async fn bind_failure(failures: &[(IpAddr, io::Error)], port: u16) -> Option<String> {
    if failures
        .iter()
        .any(|(_, err)| err.kind() == io::ErrorKind::AddrInUse)
    {
        return Some(port_in_use(port, ports::listener(port).await.as_ref()));
    }
    let messages: Vec<String> = failures
        .iter()
        .map(|(address, err)| format!("failed to listen on {address}: {err}"))
        .collect();
    (!messages.is_empty()).then(|| messages.join("; "))
}

fn port_in_use(port: u16, holder: Option<&Process>) -> String {
    match holder {
        Some(process) if matches!(process.name.as_str(), DAEMON_NAME | "mino") => {
            "another copy of Mino on this computer is already using remote access".to_owned()
        }
        Some(process) => format!(
            "{} is using port {port}, which remote access needs",
            process.name
        ),
        None => format!("another program is using port {port}, which remote access needs"),
    }
}

fn unavailable(owners: Vec<String>, error: String) -> TailscaleStatus {
    TailscaleStatus {
        state: TailscaleState::Unavailable,
        owners,
        addresses: Vec::new(),
        error: Some(error),
    }
}

fn describe(status: &TailscaleStatus) -> String {
    match status.state {
        TailscaleState::Serving => {
            let addresses: Vec<String> = status.addresses.iter().map(ToString::to_string).collect();
            format!("serving on {}", addresses.join(", "))
        }
        TailscaleState::Unavailable => {
            format!(
                "unavailable: {}",
                status.error.as_deref().unwrap_or_default()
            )
        }
        TailscaleState::Off => "off".into(),
        TailscaleState::Unknown => "unknown".into(),
    }
}

fn internal(err: &anyhow::Error) -> RpcError {
    RpcError::new(RpcError::INTERNAL_ERROR, format!("{err:#}"))
}

#[cfg(test)]
mod tests {
    use serde_json::Value;

    use mino_proto::REVISION;

    use super::*;
    use crate::daemon::Options;
    use crate::daemon::settings::Settings;

    use crate::daemon::tests::{FakeTailscale, TestPeer, node, test_daemon, test_options};

    const PEER: &str = "100.64.0.2:50000";

    fn whois(login: &str, tags: &[&str]) -> Whois {
        Whois {
            login: login.into(),
            node: "phone".into(),
            tags: tags.iter().map(ToString::to_string).collect(),
        }
    }

    fn owners() -> Vec<String> {
        vec!["me@example.com".into()]
    }

    async fn serve_owned(tailscale: FakeTailscale) -> TestPeer {
        let daemon = test_daemon(tailscale, test_options());
        daemon.settings.lock().await.tailscale = Some(Serving { owners: owners() });
        let own: Arc<[IpAddr]> = Arc::new(["100.64.0.1".parse().unwrap()]);
        let (client, server) = tokio::io::duplex(64 * 1024);
        tokio::spawn(serve_peer(server, PEER.parse().unwrap(), own, daemon));
        TestPeer::new(client)
    }

    #[test]
    fn owners_are_admitted() {
        let principal = decide(whois("me@example.com", &[]), &owners()).unwrap();
        assert_eq!(
            principal,
            Principal::Tailnet {
                login: "me@example.com".into(),
                node: "phone".into()
            }
        );
    }

    #[test]
    fn other_logins_are_rejected() {
        let rejection = decide(whois("guest@example.com", &[]), &owners()).unwrap_err();
        assert_eq!(rejection, Rejection::NotOwner("guest@example.com".into()));
    }

    #[test]
    fn tagged_devices_are_rejected() {
        let rejection = decide(whois("me@example.com", &["tag:ci"]), &owners()).unwrap_err();
        assert_eq!(rejection, Rejection::Tagged("phone".into()));
    }

    #[tokio::test]
    async fn connections_from_this_machine_are_rejected() {
        let daemon = test_daemon(FakeTailscale::default(), test_options());
        daemon.settings.lock().await.tailscale = Some(Serving { owners: owners() });
        let own = ["100.64.0.1".parse().unwrap()];
        let rejection = admit(&daemon, "100.64.0.1:50000".parse().unwrap(), &own)
            .await
            .unwrap_err();
        assert_eq!(rejection, Rejection::SelfConnection);
    }

    #[tokio::test]
    async fn owner_on_another_device_can_initialize() {
        let mut peer = serve_owned(FakeTailscale::default()).await;
        let reply = peer.initialize().await;
        assert_eq!(reply["result"]["revision"], REVISION);
    }

    #[tokio::test]
    async fn non_owner_gets_an_error_and_is_disconnected() {
        let tailscale = FakeTailscale {
            whois: whois("guest@example.com", &[]),
            ..FakeTailscale::default()
        };
        let mut peer = serve_owned(tailscale).await;
        let reply = peer.receive().await.unwrap();
        assert_eq!(reply["id"], Value::Null);
        assert_eq!(reply["error"]["code"], RpcError::NOT_OWNER);
        assert_eq!(peer.receive().await, None);
    }

    #[tokio::test]
    async fn enable_defaults_owners_to_this_login_and_persists() {
        let daemon = test_daemon(FakeTailscale::default(), test_options());
        let status = enable(&daemon, TailscaleEnableParams::default())
            .await
            .unwrap();
        assert_eq!(status.state, TailscaleState::Serving);
        assert_eq!(status.owners, owners());
        assert_eq!(status.addresses, ["127.0.0.1".parse::<IpAddr>().unwrap()]);
        assert_eq!(daemon.status.borrow().tailscale, status);
        let saved: Settings = stored::load(&daemon.paths.settings_file()).await.unwrap();
        assert_eq!(saved.tailscale, Some(Serving { owners: owners() }));

        let status = disable(&daemon).await.unwrap();
        assert_eq!(status.state, TailscaleState::Off);
        let saved: Settings = stored::load(&daemon.paths.settings_file()).await.unwrap();
        assert_eq!(saved.tailscale, None);
        std::fs::remove_dir_all(&daemon.paths.data).unwrap();
    }

    #[tokio::test]
    async fn a_port_held_by_another_program_is_reported() {
        let taken = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = taken.local_addr().unwrap().port();
        let options = Options {
            tailnet_port: port,
            ..test_options()
        };
        let daemon = test_daemon(FakeTailscale::default(), options);
        let status = enable(&daemon, TailscaleEnableParams::default())
            .await
            .unwrap();
        assert_eq!(status.state, TailscaleState::Unavailable);
        assert_eq!(
            status.error,
            Some(format!(
                "another program is using port {port}, which remote access needs"
            ))
        );
        std::fs::remove_dir_all(&daemon.paths.data).unwrap();
    }

    #[tokio::test]
    async fn changing_owners_keeps_serving_on_the_same_port() {
        let free = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = free.local_addr().unwrap().port();
        drop(free);
        let options = Options {
            tailnet_port: port,
            ..test_options()
        };
        let daemon = test_daemon(FakeTailscale::default(), options);
        enable(&daemon, TailscaleEnableParams::default())
            .await
            .unwrap();
        let params = TailscaleEnableParams {
            owners: Some(vec!["friend@example.com".into()]),
        };
        let status = enable(&daemon, params).await.unwrap();
        assert_eq!(status.state, TailscaleState::Serving);
        assert_eq!(status.error, None);
        std::fs::remove_dir_all(&daemon.paths.data).unwrap();
    }

    #[test]
    fn a_port_in_use_names_who_holds_it() {
        let mino = Process {
            name: "mino-daemon".into(),
            pid: 1,
        };
        let other = Process {
            name: "OrbStack".into(),
            pid: 2,
        };
        assert_eq!(
            port_in_use(6466, Some(&mino)),
            "another copy of Mino on this computer is already using remote access"
        );
        assert_eq!(
            port_in_use(6466, Some(&other)),
            "OrbStack is using port 6466, which remote access needs"
        );
        assert_eq!(
            port_in_use(6466, None),
            "another program is using port 6466, which remote access needs"
        );
    }

    #[tokio::test]
    async fn enable_with_no_owners_is_invalid() {
        let daemon = test_daemon(FakeTailscale::default(), test_options());
        let params = TailscaleEnableParams {
            owners: Some(Vec::new()),
        };
        let err = enable(&daemon, params).await.unwrap_err();
        assert_eq!(err.code, RpcError::INVALID_PARAMS);
    }

    #[test]
    fn hosts_are_online_untagged_devices_of_this_login() {
        let own = node("n1", "laptop", 1, "100.64.0.1");
        let desk = node("n2", "desk", 1, "100.64.0.2");
        let offline = Node {
            is_online: false,
            ..node("n3", "old", 1, "100.64.0.3")
        };
        let tagged = Node {
            tags: vec!["tag:ci".into()],
            ..node("n4", "ci", 1, "100.64.0.4")
        };
        let shared = node("n5", "friend", 2, "100.64.0.5");
        let picked = candidates(&own, vec![desk.clone(), offline, tagged, shared]);
        assert_eq!(picked, [desk]);
    }
}
