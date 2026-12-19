use serde::{Deserialize, Serialize};

use crate::rpc::Method;

#[derive(Debug)]
pub struct TerminalsOpen;

impl Method for TerminalsOpen {
    const NAME: &'static str = "terminals/open";
    type Params = TerminalsOpenParams;
    type Output = Terminal;
}

#[derive(Debug)]
pub struct TerminalsList;

impl Method for TerminalsList {
    const NAME: &'static str = "terminals/list";
    type Params = TerminalsListParams;
    type Output = Vec<Terminal>;
}

#[derive(Debug)]
pub struct TerminalsWrite;

impl Method for TerminalsWrite {
    const NAME: &'static str = "terminals/write";
    type Params = TerminalsWriteParams;
    type Output = ();
}

#[derive(Debug)]
pub struct TerminalsResize;

impl Method for TerminalsResize {
    const NAME: &'static str = "terminals/resize";
    type Params = TerminalsResizeParams;
    type Output = ();
}

#[derive(Debug)]
pub struct TerminalsClose;

impl Method for TerminalsClose {
    const NAME: &'static str = "terminals/close";
    type Params = TerminalParams;
    type Output = ();
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Terminal {
    pub id: String,
    pub session: String,
    pub number: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct TerminalSize {
    pub cols: u16,
    pub rows: u16,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct TerminalsOpenParams {
    pub session: String,
    pub size: TerminalSize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct TerminalsListParams {
    pub session: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct TerminalParams {
    pub id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct TerminalsWriteParams {
    pub id: String,
    pub data: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct TerminalsResizeParams {
    pub id: String,
    pub size: TerminalSize,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum TerminalEvent {
    Snapshot { data: String },
    Output { data: String },
    Exited,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exited_serializes_as_its_kind_alone() {
        let line = serde_json::to_string(&TerminalEvent::Exited).unwrap();
        assert_eq!(line, r#"{"kind":"exited"}"#);
    }
}
