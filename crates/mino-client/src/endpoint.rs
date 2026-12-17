use std::net::IpAddr;
use std::str::FromStr;
use std::time::Duration;
use std::{fmt, io};

use interprocess::local_socket::tokio::{Stream as LocalStream, prelude::*};
use tokio::io::{AsyncRead, AsyncWrite};
use tokio::net::TcpStream;

use mino_proto::TAILNET_PORT;

use crate::error::Error;
use crate::paths::Paths;

const CONNECT_TIMEOUT: Duration = Duration::from_secs(5);

pub trait Duplex: AsyncRead + AsyncWrite + Unpin + Send + fmt::Debug {}

impl<T> Duplex for T where T: AsyncRead + AsyncWrite + Unpin + Send + fmt::Debug {}

pub type Stream = Box<dyn Duplex>;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Endpoint {
    Local,
    Tailnet(IpAddr),
}

impl Endpoint {
    pub async fn connect(self, paths: &Paths) -> Result<Stream, Error> {
        match self {
            Self::Local => connect_local(paths).await,
            Self::Tailnet(address) => connect_tailnet(address).await,
        }
    }
}

impl FromStr for Endpoint {
    type Err = Error;

    fn from_str(text: &str) -> Result<Self, Error> {
        if text == "local" {
            return Ok(Self::Local);
        }
        text.parse()
            .map(Self::Tailnet)
            .map_err(|_| Error::InvalidEndpoint(text.into()))
    }
}

impl fmt::Display for Endpoint {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Local => f.write_str("local"),
            Self::Tailnet(address) => write!(f, "{address}"),
        }
    }
}

#[cfg(unix)]
async fn connect_local(paths: &Paths) -> Result<Stream, Error> {
    let name = paths.socket_name().map_err(Error::Unreachable)?;
    let stream = LocalStream::connect(name)
        .await
        .map_err(Error::Unreachable)?;
    Ok(Box::new(stream))
}

#[cfg(windows)]
async fn connect_local(paths: &Paths) -> Result<Stream, Error> {
    let name = paths.socket_name().map_err(Error::Unreachable)?;
    let stream = LocalStream::connect(name)
        .await
        .map_err(Error::Unreachable)?;
    let server = stream.peer_creds().map_err(Error::Io)?.pid();
    let recorded = tokio::fs::read_to_string(paths.pid_file())
        .await
        .ok()
        .and_then(|text| text.trim().parse::<u32>().ok());
    if server.is_none() || server != recorded {
        return Err(Error::UntrustedServer);
    }
    Ok(Box::new(stream))
}

async fn connect_tailnet(address: IpAddr) -> Result<Stream, Error> {
    let connecting = TcpStream::connect((address, TAILNET_PORT));
    let stream = tokio::time::timeout(CONNECT_TIMEOUT, connecting)
        .await
        .map_err(|_| Error::Unreachable(io::ErrorKind::TimedOut.into()))?
        .map_err(Error::Unreachable)?;
    stream.set_nodelay(true).map_err(Error::Io)?;
    Ok(Box::new(stream))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn local_and_ip_addresses_parse() {
        assert_eq!("local".parse::<Endpoint>().unwrap(), Endpoint::Local);
        assert_eq!(
            "100.64.0.2".parse::<Endpoint>().unwrap(),
            Endpoint::Tailnet("100.64.0.2".parse().unwrap())
        );
        assert_eq!(
            "fd7a:115c:a1e0::2".parse::<Endpoint>().unwrap(),
            Endpoint::Tailnet("fd7a:115c:a1e0::2".parse().unwrap())
        );
    }

    #[test]
    fn host_names_and_ports_are_rejected() {
        for text in ["desk", "100.64.0.2:6466", "http://100.64.0.2", ""] {
            assert!(matches!(
                text.parse::<Endpoint>(),
                Err(Error::InvalidEndpoint(_))
            ));
        }
    }
}
