use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::rpc::Method;

#[derive(Debug)]
pub struct AlertsEnable;

impl Method for AlertsEnable {
    const NAME: &'static str = "alerts/enable";
    type Params = Phone;
    type Output = ();
}

#[derive(Debug)]
pub struct AlertsDisable;

impl Method for AlertsDisable {
    const NAME: &'static str = "alerts/disable";
    type Params = AlertsDisableParams;
    type Output = ();
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct Phone {
    pub key: String,
    pub device: String,
    pub environment: PushEnvironment,
    pub kinds: Vec<AlertKind>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum PushEnvironment {
    Development,
    Production,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum AlertKind {
    Needed,
    Finished,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct AlertsDisableParams {
    pub key: String,
}
