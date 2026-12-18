use std::collections::HashMap;

use serde::{Deserialize, Serialize};

use mino_proto::{Session, SessionStatus};

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct WatchedHost {
    pub id: String,
    pub name: String,
    pub endpoint: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Hash, Deserialize)]
pub struct SessionKey {
    pub host: String,
    pub id: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Reason {
    Question,
    Failed,
    Finished,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Alert {
    pub host: String,
    pub host_name: String,
    pub session: String,
    pub title: String,
    pub reason: Reason,
}

#[derive(Debug, Default)]
pub struct Attention {
    seen: HashMap<String, HashMap<String, Seen>>,
}

#[derive(Debug, Clone, Copy)]
struct Seen {
    status: SessionStatus,
    is_unread: bool,
}

impl Attention {
    pub fn observe(&mut self, host: &WatchedHost, sessions: &[Session]) -> Vec<Alert> {
        let now: HashMap<String, Seen> = sessions
            .iter()
            .map(|session| (session.id.clone(), seen(session)))
            .collect();
        let alerts = match self.seen.get(&host.id) {
            Some(before) => sessions
                .iter()
                .filter_map(|session| {
                    let reason = reason(before.get(&session.id), session)?;
                    Some(alert(host, session, reason))
                })
                .collect(),
            None => Vec::new(),
        };
        self.seen.insert(host.id.clone(), now);
        alerts
    }

    pub fn forget(&mut self, host: &str) {
        self.seen.remove(host);
    }

    pub fn waiting(&self) -> usize {
        self.seen
            .values()
            .flat_map(HashMap::values)
            .filter(|seen| seen.status == SessionStatus::Question || seen.is_unread)
            .count()
    }
}

fn seen(session: &Session) -> Seen {
    Seen {
        status: session.status,
        is_unread: session.is_unread,
    }
}

fn reason(before: Option<&Seen>, session: &Session) -> Option<Reason> {
    let was = before.map(|seen| seen.status);
    match session.status {
        SessionStatus::Question if was != Some(SessionStatus::Question) => Some(Reason::Question),
        SessionStatus::Failed if was != Some(SessionStatus::Failed) => Some(Reason::Failed),
        SessionStatus::Idle if was == Some(SessionStatus::Working) && session.is_unread => {
            Some(Reason::Finished)
        }
        _ => None,
    }
}

fn alert(host: &WatchedHost, session: &Session, reason: Reason) -> Alert {
    Alert {
        host: host.id.clone(),
        host_name: host.name.clone(),
        session: session.id.clone(),
        title: session.title.clone(),
        reason,
    }
}

#[cfg(test)]
mod tests {
    use mino_proto::{Agent, ModelChoice};

    use super::*;

    fn host() -> WatchedHost {
        WatchedHost {
            id: "local".into(),
            name: "This computer".into(),
            endpoint: "local".into(),
        }
    }

    fn session(status: SessionStatus, is_unread: bool) -> Session {
        Session {
            id: "s1".into(),
            title: "Fix the cart".into(),
            choice: ModelChoice {
                agent: Agent::Claude,
                model: "opus".into(),
                effort: None,
            },
            project: None,
            worktree_branch: None,
            status,
            is_unread,
            updated_at_ms: 1,
            working_since_ms: None,
        }
    }

    #[test]
    fn the_first_look_at_a_host_raises_nothing() {
        let mut attention = Attention::default();
        let sessions = [session(SessionStatus::Question, true)];
        assert_eq!(attention.observe(&host(), &sessions), Vec::new());
        assert_eq!(attention.waiting(), 1);
    }

    #[test]
    fn a_question_raises_one_alert() {
        let mut attention = Attention::default();
        attention.observe(&host(), &[session(SessionStatus::Working, false)]);
        let alerts = attention.observe(&host(), &[session(SessionStatus::Question, false)]);
        assert_eq!(alerts.len(), 1);
        assert_eq!(alerts[0].reason, Reason::Question);
        let again = attention.observe(&host(), &[session(SessionStatus::Question, false)]);
        assert_eq!(again, Vec::new());
    }

    #[test]
    fn finished_work_alerts_only_while_unread() {
        let mut attention = Attention::default();
        attention.observe(&host(), &[session(SessionStatus::Working, false)]);
        let read = attention.observe(&host(), &[session(SessionStatus::Idle, false)]);
        assert_eq!(read, Vec::new());
        attention.observe(&host(), &[session(SessionStatus::Working, false)]);
        let unread = attention.observe(&host(), &[session(SessionStatus::Idle, true)]);
        assert_eq!(unread[0].reason, Reason::Finished);
    }

    #[test]
    fn a_forgotten_host_starts_over_without_alerts() {
        let mut attention = Attention::default();
        attention.observe(&host(), &[session(SessionStatus::Working, false)]);
        attention.forget("local");
        let alerts = attention.observe(&host(), &[session(SessionStatus::Failed, true)]);
        assert_eq!(alerts, Vec::new());
    }
}
