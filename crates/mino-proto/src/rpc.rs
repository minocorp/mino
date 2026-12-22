use std::fmt;

use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use ts_rs::TS;

use crate::connection::Event;

pub const EVENT: &str = "event";

pub trait Method {
    const NAME: &'static str;
    type Params: Serialize + DeserializeOwned;
    type Output: Serialize + DeserializeOwned;
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
pub enum JsonRpc {
    #[default]
    #[serde(rename = "2.0")]
    V2,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
pub struct Request {
    pub jsonrpc: JsonRpc,
    #[ts(type = "number")]
    pub id: u64,
    pub method: String,
    #[serde(default, skip_serializing_if = "Value::is_null")]
    #[ts(type = "unknown")]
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

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
pub struct Notification {
    pub jsonrpc: JsonRpc,
    pub method: String,
    #[serde(default, skip_serializing_if = "Value::is_null")]
    #[ts(type = "unknown")]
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

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
pub struct Response {
    pub jsonrpc: JsonRpc,
    #[ts(type = "number | null")]
    pub id: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(type = "unknown")]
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

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
pub struct RpcError {
    pub code: i32,
    pub message: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(type = "unknown")]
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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::connection::{Ping, Subscribe, SubscribeParams, Topic};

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
}
