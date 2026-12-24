use std::fmt;
use std::time::Duration;

use anyhow::{Context, Result, bail};
use aws_lc_rs::aead::{Aad, CHACHA20_POLY1305, LessSafeKey, NONCE_LEN, Nonce, UnboundKey};
use aws_lc_rs::hmac;
use aws_lc_rs::rand::{SystemRandom, generate};
use base64::Engine;
use base64::engine::general_purpose::{STANDARD, URL_SAFE_NO_PAD};
use serde::Serialize;

use mino_client::VERSION;
use mino_proto::{Phone, PushEnvironment};

use crate::daemon::tailscale::BoxFuture;

const SERVER: &str = "https://mino-push.mino-37c.workers.dev";
const TIMEOUT: Duration = Duration::from_secs(20);

pub trait Courier: Send + Sync + fmt::Debug {
    fn deliver(&self, push: Push) -> BoxFuture<'_, Result<Delivery>>;
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Delivery {
    Accepted,
    PhoneGone,
    TryLater,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Push {
    pub device: String,
    pub environment: PushEnvironment,
    pub collapse: String,
    pub message: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Message {
    pub session: String,
    pub title: String,
    pub body: String,
}

impl Push {
    pub fn seal(message: &Message, phone: &Phone) -> Result<Self> {
        let key = key_of(&phone.key)?;
        let signed = hmac::sign(
            &hmac::Key::new(hmac::HMAC_SHA256, &key),
            message.session.as_bytes(),
        );
        Ok(Self {
            device: phone.device.clone(),
            environment: phone.environment,
            collapse: URL_SAFE_NO_PAD.encode(signed),
            message: STANDARD.encode(encrypt(message, &key)?),
        })
    }
}

pub fn check_key(key: &str) -> Result<()> {
    key_of(key).map(drop)
}

#[derive(Debug)]
pub struct PushServer {
    url: String,
    agent: ureq::Agent,
}

impl Default for PushServer {
    fn default() -> Self {
        Self::at(SERVER)
    }
}

impl PushServer {
    fn at(server: &str) -> Self {
        let config = ureq::Agent::config_builder()
            .timeout_global(Some(TIMEOUT))
            .http_status_as_error(false)
            .user_agent(format!("mino/{VERSION}"))
            .build();
        Self {
            url: format!("{server}/v1/push"),
            agent: config.into(),
        }
    }
}

impl Courier for PushServer {
    fn deliver(&self, push: Push) -> BoxFuture<'_, Result<Delivery>> {
        let request = self.agent.post(&self.url).content_type("application/json");
        Box::pin(async move {
            let body = serde_json::to_vec(&push).expect("pushes always serialize");
            let answer = tokio::task::spawn_blocking(move || request.send(&body[..])).await?;
            match answer {
                Ok(answer) => delivery_of(answer.status().as_u16()),
                Err(_) => Ok(Delivery::TryLater),
            }
        })
    }
}

fn delivery_of(status: u16) -> Result<Delivery> {
    match status {
        200..=299 => Ok(Delivery::Accepted),
        410 => Ok(Delivery::PhoneGone),
        429 | 500..=599 => Ok(Delivery::TryLater),
        _ => bail!("the push server answered {status}"),
    }
}

fn key_of(key: &str) -> Result<[u8; 32]> {
    let bytes = STANDARD.decode(key).ok();
    bytes
        .and_then(|bytes| bytes.try_into().ok())
        .context("invalid alert key")
}

fn encrypt(message: &Message, key: &[u8; 32]) -> Result<Vec<u8>> {
    let nonce: [u8; NONCE_LEN] = generate(&SystemRandom::new())
        .ok()
        .context("no randomness is available")?
        .expose();
    let key = UnboundKey::new(&CHACHA20_POLY1305, key).expect("the key has the right length");
    let mut text = serde_json::to_vec(message).expect("messages always serialize");
    LessSafeKey::new(key)
        .seal_in_place_append_tag(Nonce::assume_unique_for_key(nonce), Aad::empty(), &mut text)
        .expect("alerts are far below the size limit");
    Ok([&nonce[..], &text].concat())
}

#[cfg(test)]
pub(super) mod tests {
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::TcpListener;

    use super::*;

    pub(in crate::daemon) fn key(byte: u8) -> String {
        STANDARD.encode([byte; 32])
    }

    pub(in crate::daemon) fn open(message: &str, key: &str) -> serde_json::Value {
        let mut sealed = STANDARD.decode(message).unwrap();
        let mut text = sealed.split_off(NONCE_LEN);
        let nonce = Nonce::try_assume_unique_for_key(&sealed).unwrap();
        let key = UnboundKey::new(&CHACHA20_POLY1305, &key_of(key).unwrap()).unwrap();
        let text = LessSafeKey::new(key).open_in_place(nonce, Aad::empty(), &mut text);
        serde_json::from_slice(text.unwrap()).unwrap()
    }

    fn phone(byte: u8) -> Phone {
        Phone {
            key: key(byte),
            device: "aa".into(),
            environment: PushEnvironment::Production,
            kinds: Vec::new(),
        }
    }

    fn message(session: &str) -> Message {
        Message {
            session: session.into(),
            title: "Fix the total".into(),
            body: "Fixed".into(),
        }
    }

    #[test]
    fn only_the_phone_can_read_a_push() {
        let push = Push::seal(&message("session-1"), &phone(1)).unwrap();
        let sent = serde_json::to_string(&push).unwrap();
        let sealed = STANDARD.decode(&push.message).unwrap();
        let sealed = String::from_utf8_lossy(&sealed);
        assert!(!sent.contains("session-1") && !sealed.contains("session-1"));
        assert!(!sealed.contains("Fix the total"));
        assert_eq!(
            open(&push.message, &key(1)),
            serde_json::json!({"session": "session-1", "title": "Fix the total", "body": "Fixed"})
        );
    }

    #[test]
    fn a_session_replaces_its_own_alert_without_being_named() {
        let first = Push::seal(&message("s1"), &phone(1)).unwrap();
        let again = Push::seal(&message("s1"), &phone(1)).unwrap();
        assert_eq!(first.collapse, again.collapse);
        assert_ne!(first.message, again.message);
        assert!(first.collapse.len() <= 64);
        let other_session = Push::seal(&message("s2"), &phone(1)).unwrap();
        let other_phone = Push::seal(&message("s1"), &phone(2)).unwrap();
        assert_ne!(first.collapse, other_session.collapse);
        assert_ne!(first.collapse, other_phone.collapse);
    }

    #[test]
    fn answers_tell_what_to_do_next() {
        assert_eq!(delivery_of(204).unwrap(), Delivery::Accepted);
        assert_eq!(delivery_of(410).unwrap(), Delivery::PhoneGone);
        assert_eq!(delivery_of(429).unwrap(), Delivery::TryLater);
        assert_eq!(delivery_of(502).unwrap(), Delivery::TryLater);
        assert!(delivery_of(400).is_err());
    }

    #[tokio::test]
    async fn pushes_are_posted_as_json() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let server = PushServer::at(&format!("http://{}", listener.local_addr().unwrap()));
        let push = Push::seal(&message("s1"), &phone(1)).unwrap();
        let body = serde_json::to_string(&push).unwrap();
        let answering = async {
            let (mut stream, _) = listener.accept().await.unwrap();
            let mut request = String::new();
            while !request.ends_with(&body) {
                let mut chunk = [0; 4096];
                let length = stream.read(&mut chunk).await.unwrap();
                request.push_str(std::str::from_utf8(&chunk[..length]).unwrap());
            }
            let answer = b"HTTP/1.1 410 Gone\r\ncontent-length: 0\r\n\r\n";
            stream.write_all(answer).await.unwrap();
            request
        };
        let (delivery, request) = tokio::join!(server.deliver(push), answering);
        assert_eq!(delivery.unwrap(), Delivery::PhoneGone);
        assert!(request.starts_with("POST /v1/push HTTP/1.1\r\n"));
    }

    #[tokio::test]
    async fn an_unreachable_server_is_tried_later() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let server = PushServer::at(&format!("http://{}", listener.local_addr().unwrap()));
        drop(listener);
        let push = Push::seal(&message("s1"), &phone(1)).unwrap();
        assert_eq!(server.deliver(push).await.unwrap(), Delivery::TryLater);
    }
}
