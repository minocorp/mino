use std::fmt::Write as _;
use std::path::Path;
use std::sync::Arc;
use std::time::Duration;

use futures_util::future::join_all;
use serde::Deserialize;
use serde::de::DeserializeOwned;
use serde_json::Value;
use tokio::time::MissedTickBehavior;

use mino_proto::{PullRequest, PullRequestState};

use crate::daemon::{Daemon, shell};

const CHECK_EVERY: Duration = Duration::from_mins(1);
const ANSWER_TIMEOUT: Duration = Duration::from_secs(15);
const FOUND_FRAGMENT: &str = "fragment Found on PullRequest{number url state isDraft isCrossRepository headRepositoryOwner{login}}";

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Tracked {
    pub session: String,
    pub branch: Option<String>,
    pub known: Option<u32>,
}

pub async fn follow(daemon: Arc<Daemon>) {
    let mut status = daemon.status.subscribe();
    let mut every_minute = tokio::time::interval(CHECK_EVERY);
    every_minute.set_missed_tick_behavior(MissedTickBehavior::Delay);
    loop {
        let has_clients = status.wait_for(|status| status.clients > 0).await.is_ok();
        if !has_clients {
            return;
        }
        tokio::select! {
            _ = every_minute.tick() => {}
            () = daemon.sessions.pull_request_check_requested() => {}
        }
        check(&daemon).await;
    }
}

async fn check(daemon: &Daemon) {
    let projects = daemon.sessions.tracked().await;
    let checks = projects
        .into_iter()
        .map(|(project, tracked)| check_project(daemon, project, tracked));
    join_all(checks).await;
}

async fn check_project(daemon: &Daemon, project: String, tracked: Vec<Tracked>) {
    let Ok(folder) = daemon.projects.folder(&project) else {
        return;
    };
    let Some(answer) = ask_github(&folder, &tracked).await else {
        return;
    };
    for (index, tracked) in tracked.iter().enumerate() {
        if let Some(pull_request) = answer.find(index, tracked) {
            daemon
                .sessions
                .set_pull_request(&tracked.session, pull_request)
                .await;
        }
    }
}

async fn ask_github(folder: &Path, tracked: &[Tracked]) -> Option<Data> {
    let has_question = |tracked: &Tracked| tracked.branch.is_some() || tracked.known.is_some();
    if !tracked.iter().any(has_question) {
        return None;
    }
    let mut cmd = shell::command("gh").await.ok()?;
    cmd.current_dir(folder)
        .args(["api", "graphql", "-F", "owner={owner}", "-F", "name={repo}"])
        .args(["-f", &format!("query={}", query(tracked))]);
    for (index, tracked) in tracked.iter().enumerate() {
        if let Some(branch) = &tracked.branch {
            cmd.args(["-f", &format!("branch{index}={branch}")]);
        }
    }
    let output = tokio::time::timeout(ANSWER_TIMEOUT, cmd.output()).await;
    let answer: Answer = serde_json::from_slice(&output.ok()?.ok()?.stdout).ok()?;
    answer.data
}

fn query(tracked: &[Tracked]) -> String {
    let mut variables = String::from("$owner:String!,$name:String!");
    let mut fields = String::from("defaultBranchRef{name}");
    for (index, tracked) in tracked.iter().enumerate() {
        if tracked.branch.is_some() {
            let _ = write!(variables, ",$branch{index}:String!");
            let _ = write!(
                fields,
                " branch{index}:pullRequests(headRefName:$branch{index},first:5,orderBy:{{field:CREATED_AT,direction:DESC}}){{nodes{{...Found}}}}"
            );
        }
        if let Some(number) = tracked.known {
            let _ = write!(
                fields,
                " known{index}:pullRequest(number:{number}){{...Found}}"
            );
        }
    }
    format!(
        "query({variables}){{viewer{{login}} repository(owner:$owner,name:$name){{{fields}}}}} {FOUND_FRAGMENT}"
    )
}

#[derive(Debug, Deserialize)]
struct Answer {
    data: Option<Data>,
}

#[derive(Debug, Deserialize)]
struct Data {
    viewer: Owner,
    repository: Value,
}

#[derive(Debug, PartialEq, Eq, Deserialize)]
struct Owner {
    login: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Found {
    number: u32,
    url: String,
    state: FoundState,
    is_draft: bool,
    is_cross_repository: bool,
    head_repository_owner: Option<Owner>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
enum FoundState {
    Open,
    Merged,
    Closed,
}

impl Data {
    fn find(&self, index: usize, tracked: &Tracked) -> Option<PullRequest> {
        let known = || parsed(&self.repository[format!("known{index}")]);
        self.newest_of_branch(index, tracked)
            .or_else(known)
            .map(PullRequest::from)
    }

    fn newest_of_branch(&self, index: usize, tracked: &Tracked) -> Option<Found> {
        let default_branch = self.repository["defaultBranchRef"]["name"].as_str();
        if tracked.branch.as_deref() == default_branch {
            return None;
        }
        let found: Vec<Found> = parsed(&self.repository[format!("branch{index}")]["nodes"])?;
        found.into_iter().find(|found| self.is_from_here(found))
    }

    fn is_from_here(&self, found: &Found) -> bool {
        !found.is_cross_repository || found.head_repository_owner.as_ref() == Some(&self.viewer)
    }
}

impl From<Found> for PullRequest {
    fn from(found: Found) -> Self {
        let state = match found.state {
            FoundState::Open if found.is_draft => PullRequestState::Draft,
            FoundState::Open => PullRequestState::Open,
            FoundState::Merged => PullRequestState::Merged,
            FoundState::Closed => PullRequestState::Closed,
        };
        Self {
            number: found.number,
            url: found.url,
            state,
        }
    }
}

fn parsed<T: DeserializeOwned>(value: &Value) -> Option<T> {
    serde_json::from_value(value.clone()).ok()
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn tracked(branch: Option<&str>, known: Option<u32>) -> Tracked {
        Tracked {
            session: "s1".into(),
            branch: branch.map(str::to_owned),
            known,
        }
    }

    fn found(number: u32, state: &str) -> Value {
        json!({
            "number": number,
            "url": format!("https://github.com/shop/web/pull/{number}"),
            "state": state,
            "isDraft": false,
            "isCrossRepository": false,
            "headRepositoryOwner": {"login": "shop"},
        })
    }

    fn from_fork(number: u32, owner: &str) -> Value {
        let mut found = found(number, "OPEN");
        found["isCrossRepository"] = json!(true);
        found["headRepositoryOwner"] = json!({ "login": owner });
        found
    }

    fn data(mut repository: Value) -> Data {
        repository["defaultBranchRef"] = json!({"name": "main"});
        serde_json::from_value(json!({"viewer": {"login": "me"}, "repository": repository}))
            .unwrap()
    }

    fn state_of(data: &Data, tracked: &Tracked) -> Option<(u32, PullRequestState)> {
        let pull_request = data.find(0, tracked)?;
        Some((pull_request.number, pull_request.state))
    }

    #[test]
    fn one_query_asks_for_every_session() {
        let query = query(&[
            tracked(Some("fix/total"), None),
            tracked(None, Some(7)),
            tracked(Some("fix/tax"), Some(8)),
        ]);
        assert!(query.starts_with(
            "query($owner:String!,$name:String!,$branch0:String!,$branch2:String!){viewer{login} "
        ));
        assert!(query.contains(" branch0:pullRequests(headRefName:$branch0,"));
        assert!(query.contains(" known1:pullRequest(number:7){...Found}"));
        assert!(query.contains(" known2:pullRequest(number:8){...Found}"));
        assert!(!query.contains("fix/total"));
    }

    #[test]
    fn the_newest_pull_request_of_the_branch_wins() {
        let data = data(json!({
            "branch0": {"nodes": [found(9, "OPEN"), found(4, "CLOSED")]},
            "known0": found(4, "CLOSED"),
        }));
        let tracked = tracked(Some("fix/total"), Some(4));
        assert_eq!(state_of(&data, &tracked), Some((9, PullRequestState::Open)));
    }

    #[test]
    fn a_known_pull_request_is_followed_after_its_branch_is_gone() {
        let data = data(json!({
            "branch0": {"nodes": [found(3, "OPEN")]},
            "known0": found(4, "MERGED"),
        }));
        let tracked = tracked(Some("main"), Some(4));
        assert_eq!(
            state_of(&data, &tracked),
            Some((4, PullRequestState::Merged))
        );
    }

    #[test]
    fn forks_count_only_when_they_are_your_own() {
        let theirs = data(json!({"branch0": {"nodes": [from_fork(5, "stranger")]}}));
        let mine = data(json!({"branch0": {"nodes": [from_fork(6, "me")]}}));
        let tracked = tracked(Some("patch-1"), None);
        assert_eq!(state_of(&theirs, &tracked), None);
        assert_eq!(state_of(&mine, &tracked), Some((6, PullRequestState::Open)));
    }

    #[test]
    fn drafts_are_told_apart_from_open_pull_requests() {
        let mut draft = found(5, "OPEN");
        draft["isDraft"] = json!(true);
        let data = data(json!({"branch0": {"nodes": [draft]}}));
        let tracked = tracked(Some("fix/total"), None);
        assert_eq!(
            state_of(&data, &tracked),
            Some((5, PullRequestState::Draft))
        );
    }

    #[test]
    fn a_missing_pull_request_leaves_the_other_answers_usable() {
        let data = data(json!({"known0": null, "branch0": {"nodes": []}}));
        assert_eq!(state_of(&data, &tracked(Some("fix/total"), Some(4))), None);
    }
}
