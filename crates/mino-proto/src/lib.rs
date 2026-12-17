use std::fmt;
use std::net::IpAddr;

use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use serde_json::Value;

pub const REVISION: u32 = 1;
pub const MIN_REVISION: u32 = 1;
pub const TAILNET_PORT: u16 = 6466;
pub const MAX_LINE_BYTES: usize = 16 * 1024 * 1024;
pub const EVENT: &str = "event";

pub trait Method {
    const NAME: &'static str;
    type Params: Serialize + DeserializeOwned;
    type Output: Serialize + DeserializeOwned;
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
pub enum JsonRpc {
    #[default]
    #[serde(rename = "2.0")]
    V2,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Request {
    pub jsonrpc: JsonRpc,
    pub id: u64,
    pub method: String,
    #[serde(default, skip_serializing_if = "Value::is_null")]
    pub params: Value,
}

impl Request {
    pub fn new<M: Method>(id: u64, params: &M::Params) -> Self {
        Self {
            jsonrpc: JsonRpc::V2,
            id,
            method: M::NAME.into(),
            params: serde_json::to_value(params).expect("protocol params always serialize"),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Notification {
    pub jsonrpc: JsonRpc,
    pub method: String,
    #[serde(default, skip_serializing_if = "Value::is_null")]
    pub params: Value,
}

impl Notification {
    pub fn event(event: &Event) -> Self {
        Self {
            jsonrpc: JsonRpc::V2,
            method: EVENT.into(),
            params: serde_json::to_value(event).expect("events always serialize"),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Response {
    pub jsonrpc: JsonRpc,
    pub id: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub result: Option<Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error: Option<RpcError>,
}

impl Response {
    pub fn ok(id: u64, result: Value) -> Self {
        Self {
            jsonrpc: JsonRpc::V2,
            id: Some(id),
            result: Some(result),
            error: None,
        }
    }

    pub fn err(id: Option<u64>, error: RpcError) -> Self {
        Self {
            jsonrpc: JsonRpc::V2,
            id,
            result: None,
            error: Some(error),
        }
    }

    pub fn into_result(self) -> Result<Value, RpcError> {
        match self.error {
            Some(error) => Err(error),
            None => Ok(self.result.unwrap_or_default()),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct RpcError {
    pub code: i32,
    pub message: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub data: Option<Value>,
}

impl RpcError {
    pub const PARSE_ERROR: i32 = -32700;
    pub const INVALID_REQUEST: i32 = -32600;
    pub const METHOD_NOT_FOUND: i32 = -32601;
    pub const INVALID_PARAMS: i32 = -32602;
    pub const INTERNAL_ERROR: i32 = -32603;
    pub const NOT_OWNER: i32 = -32001;
    pub const NOT_INITIALIZED: i32 = -32002;
    pub const UNSUPPORTED_REVISION: i32 = -32003;

    pub fn new(code: i32, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
            data: None,
        }
    }

    #[must_use]
    pub fn with_data(self, data: &impl Serialize) -> Self {
        Self {
            data: Some(serde_json::to_value(data).expect("error data always serializes")),
            ..self
        }
    }
}

impl fmt::Display for RpcError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{} ({})", self.message, self.code)
    }
}

impl std::error::Error for RpcError {}

#[derive(Debug)]
pub struct Initialize;

impl Method for Initialize {
    const NAME: &'static str = "initialize";
    type Params = InitializeParams;
    type Output = InitializeResult;
}

#[derive(Debug)]
pub struct Ping;

impl Method for Ping {
    const NAME: &'static str = "ping";
    type Params = ();
    type Output = String;
}

#[derive(Debug)]
pub struct Subscribe;

impl Method for Subscribe {
    const NAME: &'static str = "subscribe";
    type Params = SubscribeParams;
    type Output = SubscribeResult;
}

#[derive(Debug)]
pub struct Unsubscribe;

impl Method for Unsubscribe {
    const NAME: &'static str = "unsubscribe";
    type Params = UnsubscribeParams;
    type Output = ();
}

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

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Peer {
    pub name: String,
    pub version: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InitializeParams {
    pub client: Peer,
    pub revision: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InitializeResult {
    pub revision: u32,
    pub daemon: Peer,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct RevisionRange {
    pub min: u32,
    pub max: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Topic {
    Daemon,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubscribeParams {
    pub topic: Topic,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubscribeResult {
    pub subscription: u64,
    pub value: Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UnsubscribeParams {
    pub subscription: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Event {
    pub subscription: u64,
    pub value: Value,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Status {
    pub version: String,
    pub pid: u32,
    pub started_at_secs: u64,
    pub clients: usize,
    pub tailscale: TailscaleStatus,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct TailscaleStatus {
    pub state: TailscaleState,
    #[serde(default)]
    pub owners: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub addresses: Vec<IpAddr>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TailscaleState {
    #[default]
    Off,
    Serving,
    Unavailable,
    #[serde(other)]
    Unknown,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct TailscaleEnableParams {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub owners: Option<Vec<String>>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Host {
    pub node: String,
    pub name: String,
    pub os: String,
    #[serde(rename = "self")]
    pub is_self: bool,
    pub endpoints: Vec<Endpoint>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Endpoint {
    Tailnet {
        address: IpAddr,
    },
    #[serde(other)]
    Unknown,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn request_serializes_as_json_rpc() {
        let request = Request::new::<Subscribe>(
            1,
            &SubscribeParams {
                topic: Topic::Daemon,
            },
        );
        assert_eq!(
            serde_json::to_string(&request).unwrap(),
            r#"{"jsonrpc":"2.0","id":1,"method":"subscribe","params":{"topic":"daemon"}}"#
        );
    }

    #[test]
    fn request_without_params_omits_them() {
        let request = Request::new::<Ping>(7, &());
        assert_eq!(
            serde_json::to_string(&request).unwrap(),
            r#"{"jsonrpc":"2.0","id":7,"method":"ping"}"#
        );
    }

    #[test]
    fn request_without_version_is_rejected() {
        let parsed = serde_json::from_str::<Request>(r#"{"id":1,"method":"ping"}"#);
        assert!(parsed.is_err());
    }

    #[test]
    fn null_result_is_kept() {
        let response = Response::ok(3, Value::Null);
        assert_eq!(
            serde_json::to_string(&response).unwrap(),
            r#"{"jsonrpc":"2.0","id":3,"result":null}"#
        );
    }

    #[test]
    fn error_without_id_serializes_null_id() {
        let response = Response::err(None, RpcError::new(RpcError::PARSE_ERROR, "bad"));
        assert_eq!(
            serde_json::to_string(&response).unwrap(),
            r#"{"jsonrpc":"2.0","id":null,"error":{"code":-32700,"message":"bad"}}"#
        );
    }

    #[test]
    fn response_with_error_becomes_err() {
        let response: Response = serde_json::from_str(
            r#"{"jsonrpc":"2.0","id":2,"error":{"code":-32001,"message":"no"}}"#,
        )
        .unwrap();
        assert_eq!(
            response.into_result().unwrap_err().code,
            RpcError::NOT_OWNER
        );
    }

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

    #[test]
    fn unknown_topic_is_rejected() {
        let parsed = serde_json::from_str::<SubscribeParams>(r#"{"topic":"sessions"}"#);
        assert!(parsed.is_err());
    }
}
