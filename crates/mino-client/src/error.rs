use std::{fmt, io};

use mino_proto::RpcError;

#[derive(Debug)]
pub enum Error {
    Unreachable(io::Error),
    UntrustedServer,
    InvalidEndpoint(String),
    Io(io::Error),
    Rpc(RpcError),
    InvalidOutput(serde_json::Error),
    Closed,
}

impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Unreachable(err) => write!(f, "failed to reach the daemon: {err}"),
            Self::UntrustedServer => f.write_str("the local pipe is not served by the mino daemon"),
            Self::InvalidEndpoint(text) => {
                write!(
                    f,
                    "invalid endpoint {text:?}, expected \"local\" or an ip address"
                )
            }
            Self::Io(err) => write!(f, "connection failed: {err}"),
            Self::Rpc(err) => write!(f, "daemon error: {err}"),
            Self::InvalidOutput(err) => write!(f, "unexpected daemon response: {err}"),
            Self::Closed => f.write_str("daemon closed the connection"),
        }
    }
}

impl std::error::Error for Error {
    fn source(&self) -> Option<&(dyn std::error::Error + 'static)> {
        match self {
            Self::Unreachable(err) | Self::Io(err) => Some(err),
            Self::Rpc(err) => Some(err),
            Self::InvalidOutput(err) => Some(err),
            Self::UntrustedServer | Self::InvalidEndpoint(_) | Self::Closed => None,
        }
    }
}
