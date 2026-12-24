use std::collections::HashMap;

use tokio::sync::broadcast;

use mino_proto::{Action, Activity, Draft, Outcome, Step, StepStatus, Subagent, TranscriptEvent};

use crate::daemon::agent::{Delegation, Output};
use crate::daemon::sessions::conversation::{Conversation, Ended, Reading, Record};

const EVENTS_CAPACITY: usize = 1024;

#[derive(Debug, Default)]
pub struct Subagents {
    children: HashMap<String, Child>,
}

#[derive(Debug)]
struct Child {
    conversation: Conversation,
    events: broadcast::Sender<TranscriptEvent>,
}

#[derive(Debug)]
pub struct Unsaved {
    pub subagent: String,
    pub records: Vec<Record>,
}

impl Child {
    fn new(conversation: Conversation) -> Self {
        Self {
            conversation,
            events: broadcast::Sender::new(EVENTS_CAPACITY),
        }
    }

    fn finish(&mut self, outcome: Outcome, at_ms: u64) {
        if self.conversation.working_since_ms().is_some() {
            self.conversation.finish(Ended {
                at_ms,
                outcome,
                after: None,
                changes: Vec::new(),
            });
        }
    }
}

impl Subagents {
    pub fn has(&self, id: &str) -> bool {
        self.children.contains_key(id)
    }

    pub fn restore(&mut self, id: &str, records: Vec<Record>, now_ms: u64) {
        let mut child = Child::new(Conversation::load(records));
        child.finish(Outcome::Stopped, now_ms);
        child.conversation.stop_background();
        self.children.insert(id.to_owned(), child);
    }

    pub fn subscribe(
        &self,
        id: &str,
    ) -> Option<(TranscriptEvent, broadcast::Receiver<TranscriptEvent>)> {
        let child = self.children.get(id)?;
        Some((child.conversation.whole(), child.events.subscribe()))
    }

    pub fn detail(&self, id: &str, entry: u64) -> Option<&str> {
        self.children.get(id)?.conversation.detail(entry)
    }

    pub fn receive(&mut self, main: &mut Conversation, output: Output, now_ms: u64) {
        match output {
            Output::Delegated { item, delegation } => {
                self.delegate(main, None, &item, delegation, now_ms);
            }
            Output::Inside { subagent, output } => self.inside(main, &subagent, *output, now_ms),
            Output::Returned { subagent, outcome } => {
                self.returned(main, &subagent, outcome, now_ms);
            }
            output => main.apply(output),
        }
    }

    pub fn place_of(&self, item: &str) -> Option<(String, u64)> {
        self.children.iter().find_map(|(id, child)| {
            let entry = child.conversation.entry_of(item)?;
            Some((id.clone(), entry))
        })
    }

    pub fn stop_background(&mut self) {
        for child in self.children.values_mut() {
            child.conversation.stop_background();
        }
    }

    pub fn finish_all(&mut self, now_ms: u64) {
        for child in self.children.values_mut() {
            child.finish(Outcome::Stopped, now_ms);
        }
    }

    pub fn take_unsaved(&mut self) -> Vec<Unsaved> {
        let mut unsaved = Vec::new();
        for (id, child) in &mut self.children {
            let events = child.conversation.take_events();
            let records: Vec<Record> = events
                .iter()
                .filter_map(|event| child.conversation.record_of(event))
                .collect();
            for event in events {
                let _ = child.events.send(event);
            }
            if !records.is_empty() {
                unsaved.push(Unsaved {
                    subagent: id.clone(),
                    records,
                });
            }
        }
        unsaved
    }

    fn delegate(
        &mut self,
        main: &mut Conversation,
        host: Option<&str>,
        item: &str,
        delegation: Delegation,
        now_ms: u64,
    ) {
        let Delegation {
            subagent: id,
            name,
            role,
            prompt,
        } = delegation;
        let step = Step {
            action: Action::Use,
            target: name,
            status: StepStatus::Running,
            added: 0,
            removed: 0,
            subagent: Some(Subagent {
                id: id.clone(),
                role,
                started_at_ms: now_ms,
                ended_at_ms: None,
                doing: None,
            }),
            is_background: false,
        };
        self.conversation_with(main, host, item)
            .apply(Output::Stepped {
                item: item.to_owned(),
                step,
                detail: String::new(),
            });
        let child = self
            .children
            .entry(id)
            .or_insert_with(|| Child::new(Conversation::default()));
        if child.conversation.working_since_ms().is_some() {
            return;
        }
        child.conversation.begin_turn(now_ms, None, Reading::Done);
        if !prompt.is_empty() {
            child.conversation.say(Draft {
                text: prompt,
                attachments: Vec::new(),
            });
        }
    }

    fn conversation_with<'a>(
        &'a mut self,
        main: &'a mut Conversation,
        host: Option<&str>,
        item: &str,
    ) -> &'a mut Conversation {
        if main.knows(item) {
            return main;
        }
        let holder = self
            .children
            .iter()
            .find(|(_, child)| child.conversation.knows(item))
            .map(|(id, _)| id.clone())
            .or_else(|| host.map(str::to_owned));
        match holder.and_then(|id| self.children.get_mut(&id)) {
            Some(child) => &mut child.conversation,
            None => main,
        }
    }

    fn inside(&mut self, main: &mut Conversation, id: &str, output: Output, now_ms: u64) {
        let Some(child) = self.children.get_mut(id) else {
            return;
        };
        let is_resting = child.conversation.working_since_ms().is_none();
        if is_resting && !output.opens_turn() {
            child.conversation.settle(output);
            return;
        }
        if is_resting {
            child.conversation.begin_turn(now_ms, None, Reading::Done);
            self.amend(main, id, |step, subagent| {
                step.status = StepStatus::Running;
                subagent.ended_at_ms = None;
            });
        }
        if let Output::Stepped { step, .. } = &output
            && step.status == StepStatus::Running
        {
            let doing = Activity {
                action: step.action,
                target: step.target.clone(),
            };
            self.amend(main, id, |_, subagent| subagent.doing = Some(doing.clone()));
        }
        if let Output::Delegated { item, delegation } = output {
            self.delegate(main, Some(id), &item, delegation, now_ms);
        } else if let Some(child) = self.children.get_mut(id) {
            child.conversation.apply(output);
        }
    }

    fn returned(&mut self, main: &mut Conversation, id: &str, outcome: Outcome, now_ms: u64) {
        let status = match outcome {
            Outcome::Done => StepStatus::Done,
            Outcome::Stopped => StepStatus::Stopped,
            Outcome::Failed { .. } => StepStatus::Failed,
        };
        if let Some(child) = self.children.get_mut(id) {
            child.finish(outcome, now_ms);
        }
        self.amend(main, id, |step, subagent| {
            if step.status == StepStatus::Running {
                step.status = status;
                subagent.ended_at_ms = Some(now_ms);
                subagent.doing = None;
            }
        });
    }

    fn amend(
        &mut self,
        main: &mut Conversation,
        id: &str,
        change: impl Fn(&mut Step, &mut Subagent),
    ) {
        let children = self.children.values_mut();
        let _ = std::iter::once(main)
            .chain(children.map(|child| &mut child.conversation))
            .any(|conversation| conversation.amend_subagent(id, &change));
    }
}
