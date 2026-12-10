use std::fmt;

use serde::{Deserialize, Serialize};
use serde_json::Value;

pub const PROTOCOL_VERSION: u32 = 1;

#[derive(Debug, Serialize, Deserialize)]
pub struct Request {
    pub id: u64,
    #[serde(flatten)]
    pub call: Call,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(tag = "method", content = "params")]
pub enum Call {
    #[serde(rename = "initialize")]
    Initialize(InitializeParams),
    #[serde(rename = "ping")]
    Ping,
    #[serde(rename = "daemon/status")]
    Status,
    #[serde(rename = "daemon/stop")]
    Stop,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Response {
    pub id: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub result: Option<Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error: Option<RpcError>,
}

impl Response {
    pub fn ok(id: u64, result: impl Serialize) -> Self {
        let result = serde_json::to_value(result).expect("protocol results always serialize");
        Self {
            id: Some(id),
            result: Some(result),
            error: None,
        }
    }

    pub fn err(id: Option<u64>, error: RpcError) -> Self {
        Self {
            id,
            result: None,
            error: Some(error),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RpcError {
    pub code: i32,
    pub message: String,
}

impl RpcError {
    pub const PARSE_ERROR: i32 = -32700;
    pub const INVALID_REQUEST: i32 = -32600;
    pub const METHOD_NOT_FOUND: i32 = -32601;
    pub const NOT_INITIALIZED: i32 = -32002;
    pub const PROTOCOL_MISMATCH: i32 = -32003;

    pub fn new(code: i32, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
        }
    }
}

impl fmt::Display for RpcError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{} ({})", self.message, self.code)
    }
}

impl std::error::Error for RpcError {}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Peer {
    pub name: String,
    pub version: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InitializeParams {
    pub protocol: u32,
    pub client: Peer,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InitializeResult {
    pub protocol: u32,
    pub daemon: Peer,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StatusResult {
    pub version: String,
    pub pid: u32,
    pub clients: usize,
    pub uptime_secs: u64,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn request_serializes_as_method_and_params() {
        let request = Request {
            id: 1,
            call: Call::Initialize(InitializeParams {
                protocol: 1,
                client: Peer {
                    name: "t".into(),
                    version: "0".into(),
                },
            }),
        };
        assert_eq!(
            serde_json::to_string(&request).unwrap(),
            r#"{"id":1,"method":"initialize","params":{"protocol":1,"client":{"name":"t","version":"0"}}}"#
        );
    }

    #[test]
    fn request_without_params_parses() {
        let ping: Request = serde_json::from_str(r#"{"id":7,"method":"ping"}"#).unwrap();
        assert!(matches!(ping.call, Call::Ping));

        let status: Request = serde_json::from_str(r#"{"id":8,"method":"daemon/status"}"#).unwrap();
        assert!(matches!(status.call, Call::Status));
    }

    #[test]
    fn success_response_omits_error() {
        let response = Response::ok(3, "pong");
        assert_eq!(
            serde_json::to_string(&response).unwrap(),
            r#"{"id":3,"result":"pong"}"#
        );
    }
}
