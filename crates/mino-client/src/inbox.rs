use std::cmp::Reverse;

use mino_proto::{Session, SessionStatus};

use crate::hosts::KnownHost;
use crate::link::LinkState;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum Attention {
    NeedsYou,
    Working,
    Idle,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct InboxItem {
    pub host: String,
    pub host_name: String,
    pub is_offline: bool,
    pub project: Option<String>,
    pub session: Session,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct InboxSection {
    pub attention: Attention,
    pub items: Vec<InboxItem>,
}

pub fn inbox(hosts: &[KnownHost]) -> Vec<InboxSection> {
    let mut items: Vec<(Attention, InboxItem)> = items(hosts)
        .filter(|item| !item.session.is_archived)
        .map(|item| (attention_of(&item.session, item.is_offline), item))
        .collect();
    items.sort_by(|(left, left_item), (right, right_item)| {
        left.cmp(right)
            .then(
                right_item
                    .session
                    .is_pinned
                    .cmp(&left_item.session.is_pinned),
            )
            .then(
                right_item
                    .session
                    .updated_at_ms
                    .cmp(&left_item.session.updated_at_ms),
            )
    });
    let mut sections: Vec<InboxSection> = Vec::new();
    for (attention, item) in items {
        match sections.last_mut() {
            Some(section) if section.attention == attention => section.items.push(item),
            _ => sections.push(InboxSection {
                attention,
                items: vec![item],
            }),
        }
    }
    sections
}

pub fn archived(hosts: &[KnownHost]) -> Vec<InboxItem> {
    let mut items: Vec<InboxItem> = items(hosts)
        .filter(|item| item.session.is_archived)
        .collect();
    items.sort_by_key(|item| Reverse(item.session.updated_at_ms));
    items
}

pub fn attention_of(session: &Session, is_offline: bool) -> Attention {
    if is_offline {
        return Attention::Idle;
    }
    match session.status {
        SessionStatus::Working => Attention::Working,
        SessionStatus::Question | SessionStatus::Failed => Attention::NeedsYou,
        SessionStatus::Idle if session.is_unread => Attention::NeedsYou,
        SessionStatus::Idle => Attention::Idle,
    }
}

pub fn is_offline(state: LinkState) -> bool {
    !matches!(state, LinkState::Connected | LinkState::Connecting)
}

fn items(hosts: &[KnownHost]) -> impl Iterator<Item = InboxItem> {
    hosts.iter().flat_map(|host| {
        host.sessions.iter().map(|session| InboxItem {
            host: host.id.clone(),
            host_name: host.name.clone(),
            is_offline: is_offline(host.state),
            project: project_name(host, session),
            session: session.clone(),
        })
    })
}

fn project_name(host: &KnownHost, session: &Session) -> Option<String> {
    let id = session.project.as_deref()?;
    host.projects
        .iter()
        .find(|project| project.id == id)
        .map(|project| project.name.clone())
}
