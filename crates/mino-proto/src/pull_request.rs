use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::rpc::Method;

#[derive(Debug)]
pub struct PullRequestsCheck;

impl Method for PullRequestsCheck {
    const NAME: &'static str = "pull_requests/check";
    type Params = ();
    type Output = ();
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct PullRequest {
    pub number: u32,
    pub url: String,
    pub state: PullRequestState,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum PullRequestState {
    Draft,
    Open,
    Merged,
    Closed,
}
