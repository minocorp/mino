use std::net::{IpAddr, Ipv4Addr, Ipv6Addr};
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
const LOOKUP_TIMEOUT: Duration = Duration::from_secs(5);
const TAILNET_V4: Ipv4Addr = Ipv4Addr::new(100, 64, 0, 0);
const TAILNET_V4_MASK: u32 = u32::MAX << (32 - 10);
const TAILNET_V6: Ipv6Addr = Ipv6Addr::new(0xfd7a, 0x115c, 0xa1e0, 0, 0, 0, 0, 0);
const TAILNET_V6_MASK: u128 = u128::MAX << (128 - 48);

pub trait Duplex: AsyncRead + AsyncWrite + Unpin + Send + fmt::Debug {}

impl<T> Duplex for T where T: AsyncRead + AsyncWrite + Unpin + Send + fmt::Debug {}

pub type Stream = Box<dyn Duplex>;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Endpoint {
    Local,
    Tailnet(IpAddr),
}

impl Endpoint {
    pub async fn resolve(name_or_address: &str) -> Result<Self, Error> {
        let text = name_or_address.trim();
        if let Ok(address) = text.parse() {
            return Ok(Self::Tailnet(address));
        }
        if !is_host_name(text) {
            return Err(Error::InvalidAddress(text.into()));
        }
        let lookup = tokio::net::lookup_host((text, TAILNET_PORT));
        let found = tokio::time::timeout(LOOKUP_TIMEOUT, lookup)
            .await
            .map_err(|_| Error::UnknownName(text.into()))?
            .map_err(|_| Error::UnknownName(text.into()))?;
        tailnet_address(found.map(|socket| socket.ip()))
            .map(Self::Tailnet)
            .ok_or_else(|| Error::UnknownName(text.into()))
    }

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

fn is_host_name(text: &str) -> bool {
    let name = text.strip_suffix('.').unwrap_or(text);
    let has_valid_labels = name.split('.').all(|label| {
        !label.is_empty()
            && label
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_'))
    });
    let is_unfinished_ip = name
        .rsplit('.')
        .next()
        .is_some_and(|label| label.bytes().all(|byte| byte.is_ascii_digit()));
    has_valid_labels && !is_unfinished_ip
}

fn tailnet_address(found: impl Iterator<Item = IpAddr>) -> Option<IpAddr> {
    found
        .filter(|address| is_on_tailnet(*address))
        .min_by_key(IpAddr::is_ipv6)
}

fn is_on_tailnet(address: IpAddr) -> bool {
    match address {
        IpAddr::V4(address) => address.to_bits() & TAILNET_V4_MASK == TAILNET_V4.to_bits(),
        IpAddr::V6(address) => address.to_bits() & TAILNET_V6_MASK == TAILNET_V6.to_bits(),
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
    fn saved_endpoints_are_never_names_or_ports() {
        for text in ["desk", "100.64.0.2:6466", "http://100.64.0.2", ""] {
            assert!(matches!(
                text.parse::<Endpoint>(),
                Err(Error::InvalidEndpoint(_))
            ));
        }
    }

    #[tokio::test]
    async fn typed_addresses_resolve_without_a_lookup() {
        for text in ["100.64.0.2", " 100.64.0.2\n"] {
            assert_eq!(
                Endpoint::resolve(text).await.unwrap(),
                Endpoint::Tailnet("100.64.0.2".parse().unwrap())
            );
        }
    }

    #[tokio::test]
    async fn text_that_is_neither_name_nor_address_is_invalid() {
        for text in [
            "",
            "mac:6466",
            "http://mac",
            "my mac",
            "mac..ts.net",
            "100.64.1",
            "100.64.0.256",
        ] {
            assert!(matches!(
                Endpoint::resolve(text).await,
                Err(Error::InvalidAddress(_))
            ));
        }
    }

    #[tokio::test]
    async fn names_that_lead_off_the_tailnet_are_unknown() {
        assert!(matches!(
            Endpoint::resolve("localhost").await,
            Err(Error::UnknownName(_))
        ));
    }

    #[test]
    fn machine_names_are_host_names() {
        for text in ["mac", "mac-2", "mac.tail1.ts.net", "mac.tail1.ts.net."] {
            assert!(is_host_name(text));
        }
    }

    #[test]
    fn names_use_only_addresses_on_the_tailnet_and_prefer_ipv4() {
        let pick = |found: &[&str]| {
            tailnet_address(found.iter().map(|text| text.parse().unwrap()))
                .map(|address| address.to_string())
        };
        assert_eq!(
            pick(&["192.168.0.5", "fd7a:115c:a1e0::2", "100.127.255.255"]).as_deref(),
            Some("100.127.255.255")
        );
        assert_eq!(
            pick(&["fd7a:115c:a1e0::2"]).as_deref(),
            Some("fd7a:115c:a1e0::2")
        );
        assert_eq!(
            pick(&["100.63.255.255", "100.128.0.0", "fd7a:115c:a1e1::2"]),
            None
        );
    }
}
