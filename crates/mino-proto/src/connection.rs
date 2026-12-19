use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::rpc::Method;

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

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Peer {
    pub name: String,
    pub version: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct InitializeParams {
    pub client: Peer,
    pub revision: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct InitializeResult {
    pub revision: u32,
    pub daemon: Peer,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct RevisionRange {
    pub min: u32,
    pub max: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(rename_all = "lowercase")]
pub enum Topic {
    Daemon,
    Projects,
    Sessions,
    Settings,
    Session(String),
    Terminal(String),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct SubscribeParams {
    pub topic: Topic,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct SubscribeResult {
    pub subscription: u64,
    #[cfg_attr(test, ts(type = "unknown"))]
    pub value: Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct UnsubscribeParams {
    pub subscription: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Event {
    pub subscription: u64,
    #[cfg_attr(test, ts(type = "unknown"))]
    pub value: Value,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unknown_topic_is_rejected() {
        let parsed = serde_json::from_str::<SubscribeParams>(r#"{"topic":"weather"}"#);
        assert!(parsed.is_err());
    }

    #[test]
    fn session_topic_carries_its_id() {
        let params: SubscribeParams =
            serde_json::from_str(r#"{"topic":{"session":"s1"}}"#).unwrap();
        assert_eq!(params.topic, Topic::Session("s1".into()));
    }
}
