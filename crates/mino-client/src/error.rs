use std::{fmt, io};

use mino_proto::RpcError;

#[derive(Debug)]
pub enum Error {
    Unreachable(io::Error),
    UntrustedServer,
    InvalidEndpoint(String),
    InvalidAddress(String),
    UnknownName(String),
    Io(io::Error),
    Rpc(RpcError),
    InvalidOutput(serde_json::Error),
    Closed,
    TimedOut,
    Spawn(io::Error),
    StartTimeout,
    StopTimeout,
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
            Self::InvalidAddress(text) => {
                write!(
                    f,
                    "invalid address {text:?}, expected a tailscale name or ip address"
                )
            }
            Self::UnknownName(name) => {
                write!(f, "failed to find {name:?} on the tailnet")
            }
            Self::Io(err) => write!(f, "connection failed: {err}"),
            Self::Rpc(err) => write!(f, "daemon error: {err}"),
            Self::InvalidOutput(err) => write!(f, "unexpected daemon response: {err}"),
            Self::Closed => f.write_str("daemon closed the connection"),
            Self::TimedOut => f.write_str("daemon did not reply in time"),
            Self::Spawn(err) => write!(f, "failed to start mino-daemon: {err}"),
            Self::StartTimeout => f.write_str("daemon did not start in time"),
            Self::StopTimeout => f.write_str("daemon did not stop in time"),
        }
    }
}

impl std::error::Error for Error {}
