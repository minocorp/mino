use std::net::IpAddr;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::agent::Agent;
use crate::rpc::Method;

#[derive(Debug)]
pub struct DaemonStatus;

impl Method for DaemonStatus {
    const NAME: &'static str = "daemon/status";
    type Params = ();
    type Output = Status;
}

#[derive(Debug)]
pub struct DaemonStop;

impl Method for DaemonStop {
    const NAME: &'static str = "daemon/stop";
    type Params = ();
    type Output = ();
}

#[derive(Debug)]
pub struct SettingsUpdate;

impl Method for SettingsUpdate {
    const NAME: &'static str = "settings/update";
    type Params = SettingsChange;
    type Output = MachineSettings;
}

#[derive(Debug)]
pub struct HostsList;

impl Method for HostsList {
    const NAME: &'static str = "hosts/list";
    type Params = ();
    type Output = Vec<Host>;
}

#[derive(Debug)]
pub struct TailscaleEnable;

impl Method for TailscaleEnable {
    const NAME: &'static str = "tailscale/enable";
    type Params = TailscaleEnableParams;
    type Output = TailscaleStatus;
}

#[derive(Debug)]
pub struct TailscaleDisable;

impl Method for TailscaleDisable {
    const NAME: &'static str = "tailscale/disable";
    type Params = ();
    type Output = TailscaleStatus;
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct Status {
    pub version: String,
    pub pid: u32,
    #[ts(type = "number")]
    pub started_at_secs: u64,
    #[ts(type = "number")]
    pub clients: usize,
    pub tailscale: TailscaleStatus,
    #[serde(default)]
    pub is_isolated: bool,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub limits: Vec<AgentLimits>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct AgentLimits {
    pub agent: Agent,
    pub limits: Vec<UsageLimit>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct UsageLimit {
    pub window_mins: u32,
    pub used_percent: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(type = "number | null")]
    pub resets_at_ms: Option<u64>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct MachineSettings {
    pub keep_awake: bool,
    pub start_at_login: bool,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct SettingsChange {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub keep_awake: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub start_at_login: Option<bool>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct TailscaleStatus {
    pub state: TailscaleState,
    #[serde(default)]
    pub owners: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[ts(type = "Array<string>")]
    pub addresses: Vec<IpAddr>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum TailscaleState {
    #[default]
    Off,
    Serving,
    Unavailable,
    #[serde(other)]
    Unknown,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, TS)]
pub struct TailscaleEnableParams {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub owners: Option<Vec<String>>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct Host {
    pub node: String,
    pub name: String,
    pub os: String,
    #[serde(rename = "self")]
    pub is_self: bool,
    pub endpoints: Vec<Endpoint>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Endpoint {
    Tailnet {
        #[ts(type = "string")]
        address: IpAddr,
    },
    #[serde(other)]
    Unknown,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unknown_fields_are_ignored() {
        let status: TailscaleStatus =
            serde_json::from_str(r#"{"state":"off","owners":[],"later":true}"#).unwrap();
        assert_eq!(status.state, TailscaleState::Off);
    }

    #[test]
    fn unknown_state_parses_as_unknown() {
        let status: TailscaleStatus =
            serde_json::from_str(r#"{"state":"paused","owners":[]}"#).unwrap();
        assert_eq!(status.state, TailscaleState::Unknown);
    }

    #[test]
    fn unknown_endpoint_kind_parses_as_unknown() {
        let host: Host = serde_json::from_str(
            r#"{"node":"n1","name":"desk","os":"linux","self":false,"endpoints":[{"kind":"relay","url":"x"},{"kind":"tailnet","address":"100.64.0.2"}]}"#,
        )
        .unwrap();
        assert_eq!(
            host.endpoints,
            [
                Endpoint::Unknown,
                Endpoint::Tailnet {
                    address: "100.64.0.2".parse().unwrap()
                }
            ]
        );
    }
}
