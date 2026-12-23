use std::collections::HashMap;
use std::fmt;
use std::future::Future;
use std::net::{IpAddr, SocketAddr};
use std::path::{Path, PathBuf};
use std::pin::Pin;
use std::process::Stdio;
use std::time::Duration;

use anyhow::{Context, Result, bail};
use serde::Deserialize;

use crate::daemon::command;

const ANSWER_AS_CLI: &str = "TAILSCALE_BE_CLI";
const CLI_TIMEOUT: Duration = Duration::from_secs(5);
#[cfg(unix)]
const CLI_NAME: &str = "tailscale";
#[cfg(windows)]
const CLI_NAME: &str = "tailscale.exe";
#[cfg(target_os = "macos")]
const CLI_FALLBACKS: &[&str] = &[
    "/opt/homebrew/bin/tailscale",
    "/usr/local/bin/tailscale",
    "/Applications/Tailscale.app/Contents/MacOS/Tailscale",
];
#[cfg(all(unix, not(target_os = "macos")))]
const CLI_FALLBACKS: &[&str] = &["/usr/bin/tailscale", "/usr/local/bin/tailscale"];
#[cfg(windows)]
const CLI_FALLBACKS: &[&str] = &[r"C:\Program Files\Tailscale\tailscale.exe"];

pub type BoxFuture<'a, T> = Pin<Box<dyn Future<Output = T> + Send + 'a>>;

pub trait Tailscale: Send + Sync + fmt::Debug {
    fn status(&self) -> BoxFuture<'_, Result<Snapshot>>;
    fn whois(&self, peer: SocketAddr) -> BoxFuture<'_, Result<Whois>>;
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Snapshot {
    pub login: String,
    pub own: Node,
    pub peers: Vec<Node>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Node {
    pub id: String,
    pub name: String,
    pub os: String,
    pub user: u64,
    pub addresses: Vec<IpAddr>,
    pub is_online: bool,
    pub tags: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Whois {
    pub login: String,
    pub node: String,
    pub tags: Vec<String>,
}

#[derive(Debug, Default)]
pub struct TailscaleCli;

impl Tailscale for TailscaleCli {
    fn status(&self) -> BoxFuture<'_, Result<Snapshot>> {
        Box::pin(async { parse_status(&run_cli(&["status", "--json"]).await?) })
    }

    fn whois(&self, peer: SocketAddr) -> BoxFuture<'_, Result<Whois>> {
        Box::pin(async move {
            let target = peer.to_string();
            parse_whois(&run_cli(&["whois", "--json", &target]).await?)
        })
    }
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "PascalCase")]
struct StatusJson {
    backend_state: String,
    #[serde(rename = "Self")]
    own: Option<PeerJson>,
    #[serde(default)]
    peer: Option<HashMap<String, PeerJson>>,
    #[serde(default)]
    user: Option<HashMap<String, UserJson>>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "PascalCase")]
struct PeerJson {
    #[serde(rename = "ID")]
    id: String,
    #[serde(default)]
    host_name: String,
    #[serde(rename = "DNSName", default)]
    dns_name: String,
    #[serde(rename = "OS", default)]
    os: String,
    #[serde(rename = "UserID")]
    user_id: u64,
    #[serde(rename = "TailscaleIPs", default)]
    tailscale_ips: Option<Vec<IpAddr>>,
    #[serde(default)]
    online: bool,
    #[serde(default)]
    tags: Option<Vec<String>>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "PascalCase")]
struct UserJson {
    login_name: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "PascalCase")]
struct WhoisJson {
    node: WhoisNodeJson,
    user_profile: UserJson,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "PascalCase")]
struct WhoisNodeJson {
    #[serde(rename = "StableID")]
    stable_id: String,
    #[serde(default)]
    computed_name: String,
    #[serde(default)]
    tags: Option<Vec<String>>,
}

async fn run_cli(args: &[&str]) -> Result<Vec<u8>> {
    let program = find_cli().await.context("tailscale is not installed")?;
    let output = tokio::time::timeout(CLI_TIMEOUT, cli_command(&program, args).output())
        .await
        .context("tailscale did not answer in time")?
        .context("failed to run tailscale")?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        bail!("tailscale {} failed: {}", args.join(" "), stderr.trim());
    }
    Ok(output.stdout)
}

fn cli_command(program: &Path, args: &[&str]) -> tokio::process::Command {
    let mut cmd = tokio::process::Command::from(command(program));
    cmd.args(args)
        .env(ANSWER_AS_CLI, "1")
        .stdin(Stdio::null())
        .kill_on_drop(true);
    cmd
}

async fn find_cli() -> Option<PathBuf> {
    let on_path: Vec<PathBuf> = std::env::var_os("PATH").map_or_default(|path| {
        std::env::split_paths(&path)
            .map(|dir| dir.join(CLI_NAME))
            .collect()
    });
    let fallbacks = CLI_FALLBACKS.iter().map(PathBuf::from);
    for candidate in on_path.into_iter().chain(fallbacks) {
        if tokio::fs::metadata(&candidate)
            .await
            .is_ok_and(|metadata| metadata.is_file())
        {
            return Some(candidate);
        }
    }
    None
}

fn parse_status(bytes: &[u8]) -> Result<Snapshot> {
    let status: StatusJson = serde_json::from_slice(bytes).context("invalid tailscale status")?;
    if status.backend_state != "Running" {
        bail!("tailscale is not running ({})", status.backend_state);
    }
    let own = status.own.context("tailscale status has no self node")?;
    let login = status
        .user
        .unwrap_or_default()
        .remove(&own.user_id.to_string())
        .map(|user| user.login_name)
        .context("tailscale status has no login for this device")?;
    let peers = status
        .peer
        .unwrap_or_default()
        .into_values()
        .map(node)
        .collect();
    Ok(Snapshot {
        login,
        own: node(own),
        peers,
    })
}

fn parse_whois(bytes: &[u8]) -> Result<Whois> {
    let whois: WhoisJson = serde_json::from_slice(bytes).context("invalid tailscale whois")?;
    let node = if whois.node.computed_name.is_empty() {
        whois.node.stable_id
    } else {
        whois.node.computed_name
    };
    Ok(Whois {
        login: whois.user_profile.login_name,
        node,
        tags: whois.node.tags.unwrap_or_default(),
    })
}

fn node(peer: PeerJson) -> Node {
    let name = peer
        .dns_name
        .split('.')
        .next()
        .filter(|label| !label.is_empty())
        .unwrap_or(&peer.host_name)
        .to_owned();
    Node {
        id: peer.id,
        name,
        os: peer.os,
        user: peer.user_id,
        addresses: peer.tailscale_ips.unwrap_or_default(),
        is_online: peer.online,
        tags: peer.tags.unwrap_or_default(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const STATUS: &str = r#"{
        "BackendState": "Running",
        "Self": {"ID": "n1", "HostName": "Laptop", "DNSName": "laptop.tail1.ts.net.", "OS": "macOS", "UserID": 1, "TailscaleIPs": ["100.64.0.1", "fd7a:115c:a1e0::1"], "Online": true},
        "Peer": {
            "key2": {"ID": "n2", "HostName": "desk", "DNSName": "desk.tail1.ts.net.", "OS": "linux", "UserID": 1, "TailscaleIPs": ["100.64.0.2"], "Online": true},
            "key3": {"ID": "n3", "HostName": "build", "DNSName": "", "OS": "linux", "UserID": 9, "TailscaleIPs": ["100.64.0.3"], "Online": true, "Tags": ["tag:ci"]}
        },
        "User": {
            "1": {"ID": 1, "LoginName": "me@example.com", "DisplayName": "Me"},
            "9": {"ID": 9, "LoginName": "tagged-devices", "DisplayName": "Tagged Devices"}
        }
    }"#;

    #[test]
    fn status_names_this_device_login_and_peers() {
        let snapshot = parse_status(STATUS.as_bytes()).unwrap();
        assert_eq!(snapshot.login, "me@example.com");
        assert_eq!(snapshot.own.name, "laptop");
        assert_eq!(
            snapshot.own.addresses,
            [
                "100.64.0.1".parse::<IpAddr>().unwrap(),
                "fd7a:115c:a1e0::1".parse().unwrap()
            ]
        );
        let mut names: Vec<_> = snapshot
            .peers
            .iter()
            .map(|peer| peer.name.as_str())
            .collect();
        names.sort_unstable();
        assert_eq!(names, ["build", "desk"]);
    }

    #[test]
    fn peer_without_dns_name_uses_host_name() {
        let snapshot = parse_status(STATUS.as_bytes()).unwrap();
        let build = snapshot.peers.iter().find(|peer| peer.id == "n3").unwrap();
        assert_eq!(build.name, "build");
        assert_eq!(build.tags, ["tag:ci"]);
    }

    #[test]
    fn stopped_tailscale_is_an_error() {
        let err = parse_status(
            br#"{"BackendState": "Stopped", "Self": null, "Peer": null, "User": null}"#,
        )
        .unwrap_err();
        assert_eq!(err.to_string(), "tailscale is not running (Stopped)");
    }

    #[test]
    fn whois_names_login_and_device() {
        let whois = parse_whois(br#"{"Node": {"StableID": "n2", "ComputedName": "desk"}, "UserProfile": {"LoginName": "me@example.com"}}"#).unwrap();
        assert_eq!(
            whois,
            Whois {
                login: "me@example.com".into(),
                node: "desk".into(),
                tags: Vec::new(),
            }
        );
    }

    #[test]
    fn whois_keeps_tags() {
        let whois = parse_whois(br#"{"Node": {"StableID": "n3", "Tags": ["tag:ci"]}, "UserProfile": {"LoginName": "tagged-devices"}}"#).unwrap();
        assert_eq!(whois.node, "n3");
        assert_eq!(whois.tags, ["tag:ci"]);
    }

    #[test]
    fn the_mac_app_is_asked_to_answer_as_a_cli() {
        let cmd = cli_command(Path::new("tailscale"), &["status"]);
        let is_set = cmd
            .as_std()
            .get_envs()
            .any(|(name, value)| name == ANSWER_AS_CLI && value.is_some());
        assert!(is_set);
    }
}
