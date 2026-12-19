use std::fmt;

use mino_proto::RpcError;

#[derive(Debug, Clone, PartialEq, Eq, uniffi::Error)]
pub enum CoreError {
    Offline,
    NotOwner,
    Outdated,
    TimedOut,
    UnknownComputer,
    InvalidAddress,
    CannotStart,
    Rejected { message: String },
}

impl fmt::Display for CoreError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Offline => f.write_str("the computer is offline"),
            Self::NotOwner => f.write_str("the computer does not trust this device"),
            Self::Outdated => f.write_str("the computer runs another protocol revision"),
            Self::TimedOut => f.write_str("the computer did not reply in time"),
            Self::UnknownComputer => f.write_str("no such computer"),
            Self::InvalidAddress => f.write_str("invalid address"),
            Self::CannotStart => f.write_str("the daemon did not start"),
            Self::Rejected { message } => write!(f, "the computer refused: {message}"),
        }
    }
}

impl std::error::Error for CoreError {}

impl From<mino_client::Error> for CoreError {
    fn from(err: mino_client::Error) -> Self {
        match err {
            mino_client::Error::Rpc(err) => err.into(),
            mino_client::Error::TimedOut => Self::TimedOut,
            mino_client::Error::InvalidOutput(_) => Self::Outdated,
            mino_client::Error::Unreachable(_)
            | mino_client::Error::UntrustedServer
            | mino_client::Error::InvalidEndpoint(_)
            | mino_client::Error::Io(_)
            | mino_client::Error::Closed
            | mino_client::Error::StopTimeout => Self::Offline,
            mino_client::Error::Spawn(_) | mino_client::Error::StartTimeout => Self::CannotStart,
        }
    }
}

impl From<RpcError> for CoreError {
    fn from(err: RpcError) -> Self {
        match err.code {
            RpcError::NOT_OWNER => Self::NotOwner,
            RpcError::UNSUPPORTED_REVISION => Self::Outdated,
            _ => Self::Rejected {
                message: err.message,
            },
        }
    }
}
