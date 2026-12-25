use std::collections::{BTreeSet, HashMap, HashSet};

use serde::{Deserialize, Serialize};

use mino_proto::{
    Attachment, ChangeTotals, Draft, EndedTask, Entry, EntryBody, FileChange, History, Latest,
    Outcome, Question, SessionStatus, ShownImage, Step, StepStatus, Subagent, TranscriptEvent,
    Turn, TurnEnd,
};

use crate::daemon::agent::{Answer, Output};
use crate::daemon::git::Restore;

const WINDOW_ENTRIES: usize = 200;
const REPLY_MAX_CHARS: usize = 280;
const TARGET_MAX_CHARS: usize = 120;
const CODE_FENCE: &str = "```";
const TABLE_EDGE: char = '|';
const LINE_MARKERS: [&str; 3] = ["- ", "* ", "> "];

#[derive(Debug, Default)]
pub struct Conversation {
    entries: Vec<EntryRecord>,
    turns: Vec<TurnRecord>,
    unsaved: BTreeSet<u64>,
    events: Vec<TranscriptEvent>,
    last_entry: u64,
    last_turn: u64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Record {
    Entry(EntryRecord),
    Removed(u64),
    Turn(TurnRecord),
}

impl Record {
    pub fn uploads(&self) -> Vec<String> {
        match self {
            Self::Entry(record) => record.uploads(),
            Self::Removed(_) | Self::Turn(_) => Vec::new(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct EntryRecord {
    #[serde(flatten)]
    entry: Entry,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    detail: String,
    #[serde(skip)]
    item: String,
}

impl EntryRecord {
    fn uploads(&self) -> Vec<String> {
        match &self.entry.body {
            EntryBody::Message { draft, .. } => {
                let attachments = draft.attachments.iter();
                attachments.map(|file| file.id.clone()).collect()
            }
            EntryBody::Images { .. } => self.shown(),
            EntryBody::Text { .. } | EntryBody::Step { .. } | EntryBody::Question { .. } => {
                Vec::new()
            }
        }
    }

    fn shown(&self) -> Vec<String> {
        match &self.entry.body {
            EntryBody::Images { images } => images.iter().map(|image| image.id.clone()).collect(),
            _ => Vec::new(),
        }
    }

    fn attachments(&self) -> Vec<String> {
        match &self.entry.body {
            EntryBody::Message { draft, .. } => draft
                .attachments
                .iter()
                .map(|file| file.id.clone())
                .collect(),
            _ => Vec::new(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct TurnRecord {
    #[serde(flatten)]
    turn: Turn,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    anchors: Option<Anchors>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    before: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    after: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
struct Anchors {
    first: String,
    last: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Ended {
    pub at_ms: u64,
    pub outcome: Outcome,
    pub after: Option<String>,
    pub changes: Vec<FileChange>,
}

#[derive(Debug, PartialEq, Eq)]
pub struct Gap {
    pub from: String,
    pub to: Option<String>,
    pub touched: HashSet<String>,
}

#[derive(Debug, PartialEq, Eq)]
pub struct Undone {
    pub draft: Draft,
    pub images: Vec<String>,
    pub dropped_attachments: Vec<String>,
    pub last_kept: Option<String>,
    pub first_removed: Option<String>,
}

impl Conversation {
    pub fn load(records: Vec<Record>) -> Self {
        let mut conversation = Self::default();
        for record in records {
            conversation.restore(record);
        }
        conversation
    }

    fn restore(&mut self, record: Record) {
        match record {
            Record::Entry(record) => {
                self.last_entry = self.last_entry.max(record.entry.id);
                match self.position(record.entry.id) {
                    Some(position) => self.entries[position] = record,
                    None => self.entries.push(record),
                }
            }
            Record::Removed(id) => self.entries.retain(|record| record.entry.id != id),
            Record::Turn(record) => {
                self.last_turn = self.last_turn.max(record.turn.id);
                let known = self
                    .turns
                    .iter_mut()
                    .find(|known| known.turn.id == record.turn.id);
                match known {
                    Some(known) => *known = record,
                    None => self.turns.push(record),
                }
            }
        }
    }

    pub fn take_events(&mut self) -> Vec<TranscriptEvent> {
        std::mem::take(&mut self.events)
    }

    pub fn record_of(&self, event: &TranscriptEvent) -> Option<Record> {
        match event {
            TranscriptEvent::Entry { entry } => {
                let position = self.position(entry.id)?;
                Some(Record::Entry(self.entries[position].clone()))
            }
            TranscriptEvent::Remove { id } => Some(Record::Removed(*id)),
            TranscriptEvent::Turn { turn } => self
                .turns
                .iter()
                .find(|record| record.turn.id == turn.id)
                .cloned()
                .map(Record::Turn),
            TranscriptEvent::Append { .. } | TranscriptEvent::Snapshot { .. } => None,
        }
    }

    pub fn records(&self) -> Vec<Record> {
        let turns = self.turns.iter().cloned().map(Record::Turn);
        let entries = self.entries.iter().cloned().map(Record::Entry);
        turns.chain(entries).collect()
    }

    pub fn snapshot(&self) -> TranscriptEvent {
        let History {
            entries,
            turns,
            has_earlier,
        } = self.history(u64::MAX);
        TranscriptEvent::Snapshot {
            entries,
            turns,
            has_earlier,
        }
    }

    pub fn whole(&self) -> TranscriptEvent {
        TranscriptEvent::Snapshot {
            entries: self
                .entries
                .iter()
                .map(|record| record.entry.clone())
                .collect(),
            turns: self
                .turns
                .iter()
                .map(|record| record.turn.clone())
                .collect(),
            has_earlier: false,
        }
    }

    pub fn history(&self, before: u64) -> History {
        let turns: Vec<&TurnRecord> = self
            .turns
            .iter()
            .filter(|record| record.turn.id < before)
            .collect();
        let first = self.window_start(&turns);
        let from = if first == 0 { 0 } else { turns[first].turn.id };
        History {
            entries: self
                .entries
                .iter()
                .filter(|record| from <= record.entry.turn && record.entry.turn < before)
                .map(|record| record.entry.clone())
                .collect(),
            turns: turns[first..]
                .iter()
                .map(|record| record.turn.clone())
                .collect(),
            has_earlier: first > 0,
        }
    }

    pub fn status(&self) -> SessionStatus {
        let Some(last) = self.turns.last() else {
            return SessionStatus::Idle;
        };
        match &last.turn.end {
            None if self.open_question().is_some() => SessionStatus::Question,
            None => SessionStatus::Working,
            Some(TurnEnd {
                outcome: Outcome::Failed { .. },
                ..
            }) => SessionStatus::Failed,
            Some(_) => SessionStatus::Idle,
        }
    }

    pub fn latest(&self) -> Option<Latest> {
        let turn = &self.turns.last()?.turn;
        match &turn.end {
            None => self
                .open_question()
                .and_then(question_of)
                .or_else(|| self.running_step()),
            Some(TurnEnd {
                outcome: Outcome::Failed { message },
                ..
            }) => Some(Latest::Failure {
                message: message.clone(),
            }),
            Some(_) => Some(Latest::Reply {
                text: self.last_text().map_or_else(String::new, excerpt),
                changes: totals_of(&turn.changes),
            }),
        }
    }

    pub fn working_since_ms(&self) -> Option<u64> {
        self.current().map(|record| record.turn.started_at_ms)
    }

    pub fn tree_before_turn(&self) -> Option<&str> {
        self.current()?.before.as_deref()
    }

    pub fn trees(&self, turn: u64) -> Option<(&str, &str)> {
        let record = self.turns.iter().find(|record| record.turn.id == turn)?;
        record.before.as_deref().zip(record.after.as_deref())
    }

    pub fn detail(&self, entry: u64) -> Option<&str> {
        let position = self.position(entry)?;
        Some(&self.entries[position].detail)
    }

    pub fn begin_turn(&mut self, started_at_ms: u64, before: Option<String>, unread: Reading) {
        self.open_turn(started_at_ms, before, unread, None);
    }

    pub fn wake(&mut self, started_at_ms: u64, before: Option<String>, by: EndedTask) {
        self.open_turn(started_at_ms, before, Reading::Done, Some(by));
    }

    fn open_turn(
        &mut self,
        started_at_ms: u64,
        before: Option<String>,
        unread: Reading,
        woken_by: Option<EndedTask>,
    ) {
        self.last_turn += 1;
        let turn = Turn {
            id: self.last_turn,
            started_at_ms,
            end: None,
            changes: Vec::new(),
            woken_by,
        };
        self.events
            .push(TranscriptEvent::Turn { turn: turn.clone() });
        self.turns.push(TurnRecord {
            turn,
            anchors: None,
            before,
            after: None,
        });
        for draft in self.remove_unread() {
            self.push_message(draft, unread);
        }
    }

    pub fn say(&mut self, draft: Draft) -> u64 {
        let is_first = !self
            .entries
            .iter()
            .any(|record| record.entry.turn == self.last_turn);
        let reading = if is_first {
            Reading::Done
        } else {
            Reading::Waiting
        };
        self.push_message(draft, reading)
    }

    pub fn show(&mut self, images: Vec<ShownImage>) {
        self.push(EntryBody::Images { images }, String::new(), String::new());
    }

    pub fn has_unread(&self) -> bool {
        self.entries.iter().any(is_unread)
    }

    pub fn unread(&self) -> Vec<(u64, Draft)> {
        self.entries
            .iter()
            .filter_map(|record| match &record.entry.body {
                EntryBody::Message {
                    draft,
                    is_read: false,
                } => Some((record.entry.id, draft.clone())),
                _ => None,
            })
            .collect()
    }

    pub fn withdraw_unread(&mut self) -> Draft {
        let messages = self.remove_unread();
        let texts: Vec<&str> = messages.iter().map(|draft| draft.text.as_str()).collect();
        let text = texts.join("\n");
        let attachments: Vec<Attachment> = messages
            .into_iter()
            .flat_map(|draft| draft.attachments)
            .collect();
        Draft { text, attachments }
    }

    pub fn apply(&mut self, output: Output) {
        match output {
            Output::Read { message } => self.read(message),
            Output::Wrote { item, text } => self.write(item, text),
            Output::Said { item, text } => self.text(item, text),
            Output::Stepped { item, step, detail } => self.step(item, step, detail),
            Output::Asked { item, questions } => self.ask(item, questions),
            Output::Anchored { at } => self.anchor(at),
            Output::Started { .. }
            | Output::Titled { .. }
            | Output::Called { .. }
            | Output::Delegated { .. }
            | Output::Inside { .. }
            | Output::Returned { .. }
            | Output::Background { .. }
            | Output::Woke { .. }
            | Output::Delayed { .. }
            | Output::Used { .. }
            | Output::Limited { .. }
            | Output::Finished { .. }
            | Output::Exited { .. } => {}
        }
    }

    pub fn settle(&mut self, output: Output) {
        let is_known = match &output {
            Output::Stepped { item, .. } => self.knows(item),
            _ => false,
        };
        if is_known {
            self.apply(output);
        }
    }

    pub fn entry_of(&self, item: &str) -> Option<u64> {
        let position = self.position_of_item(item)?;
        Some(self.entries[position].entry.id)
    }

    pub fn stop_background(&mut self) {
        for position in 0..self.entries.len() {
            if let EntryBody::Step { step } = &mut self.entries[position].entry.body
                && is_running_in_background(step)
            {
                step.status = StepStatus::Stopped;
                self.publish(position);
            }
        }
    }

    pub fn knows(&self, item: &str) -> bool {
        self.position_of_item(item).is_some()
    }

    pub fn amend_subagent(&mut self, id: &str, change: impl Fn(&mut Step, &mut Subagent)) -> bool {
        let position = self.entries.iter().rposition(|record| {
            matches!(&record.entry.body, EntryBody::Step { step }
                if step.subagent.as_ref().is_some_and(|subagent| subagent.id == id))
        });
        let Some(position) = position else {
            return false;
        };
        let EntryBody::Step { step } = &mut self.entries[position].entry.body else {
            return false;
        };
        let before = step.clone();
        if let Some(mut subagent) = step.subagent.take() {
            change(step, &mut subagent);
            step.subagent = Some(subagent);
        }
        if *step != before {
            self.publish(position);
        }
        true
    }

    pub fn answer(&mut self, entry: u64, given: Vec<String>) -> Option<Answer> {
        let position = self.position(entry)?;
        let record = &mut self.entries[position];
        let EntryBody::Question {
            questions,
            answers,
            is_open: is_open @ true,
        } = &mut record.entry.body
        else {
            return None;
        };
        *is_open = false;
        answers.clone_from(&given);
        let answer = Answer {
            id: entry,
            item: record.item.clone(),
            questions: questions.clone(),
            answers: given,
        };
        self.publish(position);
        Some(answer)
    }

    pub fn finish(&mut self, ended: Ended) {
        let status = match ended.outcome {
            Outcome::Done => StepStatus::Done,
            Outcome::Stopped | Outcome::Failed { .. } => StepStatus::Stopped,
        };
        let unsaved = std::mem::take(&mut self.unsaved);
        for position in 0..self.entries.len() {
            let entry = &mut self.entries[position].entry;
            if close(entry, status, ended.at_ms) || unsaved.contains(&entry.id) {
                self.publish(position);
            }
        }
        let Some(record) = self.turns.last_mut() else {
            return;
        };
        record.turn.end = Some(TurnEnd {
            at_ms: ended.at_ms,
            outcome: ended.outcome,
        });
        record.turn.changes = ended.changes;
        record.after = ended.after;
        let turn = record.turn.clone();
        self.events.push(TranscriptEvent::Turn { turn });
    }

    pub fn restores(&self, turn: u64) -> Vec<Restore> {
        let mut seen = HashSet::new();
        self.turns
            .iter()
            .filter(|record| record.turn.id >= turn)
            .filter_map(|record| {
                let paths: Vec<String> = record
                    .turn
                    .changes
                    .iter()
                    .filter(|change| seen.insert(change.path.clone()))
                    .map(|change| change.path.clone())
                    .collect();
                let tree = record.before.clone()?;
                (!paths.is_empty()).then_some(Restore { tree, paths })
            })
            .collect()
    }

    pub fn gaps(&self, turn: u64) -> Vec<Gap> {
        let mut gaps = Vec::new();
        let mut touched = HashSet::new();
        let mut last_after: Option<&String> = None;
        for record in self.turns.iter().filter(|record| record.turn.id >= turn) {
            if let Some((from, to)) = last_after.zip(record.before.as_ref()) {
                gaps.push(Gap {
                    from: from.clone(),
                    to: Some(to.clone()),
                    touched: touched.clone(),
                });
            }
            let paths = record.turn.changes.iter().map(|change| change.path.clone());
            touched.extend(paths);
            last_after = record.after.as_ref().or(last_after);
        }
        gaps.extend(last_after.map(|from| Gap {
            from: from.clone(),
            to: None,
            touched,
        }));
        gaps
    }

    pub fn can_undo(&self, turn: u64) -> bool {
        self.turns.iter().any(|record| record.turn.id == turn)
            && self.entries.iter().any(|record| {
                record.entry.turn == turn && matches!(record.entry.body, EntryBody::Message { .. })
            })
    }

    pub fn uploads(&self) -> HashSet<String> {
        self.entries.iter().flat_map(EntryRecord::uploads).collect()
    }

    pub fn undo(&mut self, turn: u64) -> Option<Undone> {
        let position = self
            .turns
            .iter()
            .position(|record| record.turn.id == turn)?;
        let draft = self.entries.iter().find_map(|record| {
            match (&record.entry.body, record.entry.turn == turn) {
                (EntryBody::Message { draft, .. }, true) => Some(draft.clone()),
                _ => None,
            }
        })?;
        let draft_ids: HashSet<&str> = draft
            .attachments
            .iter()
            .map(|file| file.id.as_str())
            .collect();
        let removed = self.turns.split_off(position);
        let undone: Vec<EntryRecord> = self
            .entries
            .extract_if(.., |record| record.entry.turn >= turn)
            .collect();
        let images = undone.iter().flat_map(EntryRecord::shown).collect();
        let dropped_attachments = undone
            .iter()
            .flat_map(EntryRecord::attachments)
            .filter(|id| !draft_ids.contains(id.as_str()))
            .collect();
        self.events.push(self.snapshot());
        Some(Undone {
            draft,
            images,
            dropped_attachments,
            last_kept: self
                .turns
                .iter()
                .rev()
                .find_map(|record| Some(record.anchors.as_ref()?.last.clone())),
            first_removed: removed
                .iter()
                .find_map(|record| Some(record.anchors.as_ref()?.first.clone())),
        })
    }

    fn window_start(&self, turns: &[&TurnRecord]) -> usize {
        let mut counts: HashMap<u64, usize> = HashMap::new();
        for record in &self.entries {
            *counts.entry(record.entry.turn).or_default() += 1;
        }
        let mut first = turns.len();
        let mut kept = 0;
        while first > 0 && (first == turns.len() || kept < WINDOW_ENTRIES) {
            first -= 1;
            kept += counts
                .get(&turns[first].turn.id)
                .copied()
                .unwrap_or_default();
        }
        first
    }

    fn current(&self) -> Option<&TurnRecord> {
        self.turns.last().filter(|record| record.turn.end.is_none())
    }

    fn open_question(&self) -> Option<&EntryRecord> {
        self.latest_entries()
            .find(|record| matches!(record.entry.body, EntryBody::Question { is_open: true, .. }))
    }

    fn running_step(&self) -> Option<Latest> {
        self.latest_entries()
            .find_map(|record| match &record.entry.body {
                EntryBody::Step { step }
                    if step.status == StepStatus::Running && !step.is_background =>
                {
                    let target = step.target.lines().next().unwrap_or_default();
                    Some(Latest::Step {
                        step: Step {
                            target: clipped(target, TARGET_MAX_CHARS),
                            ..step.clone()
                        },
                    })
                }
                _ => None,
            })
    }

    fn last_text(&self) -> Option<&str> {
        self.latest_entries()
            .find_map(|record| match &record.entry.body {
                EntryBody::Text { text } => Some(text.as_str()),
                _ => None,
            })
    }

    fn latest_entries(&self) -> impl Iterator<Item = &EntryRecord> {
        self.entries
            .iter()
            .rev()
            .take_while(|record| record.entry.turn == self.last_turn)
    }

    fn position(&self, entry: u64) -> Option<usize> {
        self.entries
            .iter()
            .rposition(|record| record.entry.id == entry)
    }

    fn position_of_item(&self, item: &str) -> Option<usize> {
        self.entries.iter().rposition(|record| record.item == item)
    }

    fn push_message(&mut self, draft: Draft, reading: Reading) -> u64 {
        let is_read = reading == Reading::Done;
        let body = EntryBody::Message { draft, is_read };
        self.push(body, String::new(), String::new())
    }

    fn push(&mut self, body: EntryBody, item: String, detail: String) -> u64 {
        self.last_entry += 1;
        self.entries.push(EntryRecord {
            entry: Entry {
                id: self.last_entry,
                turn: self.last_turn,
                body,
            },
            detail,
            item,
        });
        self.publish(self.entries.len() - 1);
        self.last_entry
    }

    fn publish(&mut self, position: usize) {
        let entry = self.entries[position].entry.clone();
        self.events.push(TranscriptEvent::Entry { entry });
    }

    fn remove(&mut self, position: usize) -> EntryRecord {
        let record = self.entries.remove(position);
        let id = record.entry.id;
        self.events.push(TranscriptEvent::Remove { id });
        record
    }

    fn remove_unread(&mut self) -> Vec<Draft> {
        let mut drafts = Vec::new();
        while let Some(position) = self.entries.iter().position(is_unread) {
            if let EntryBody::Message { draft, .. } = self.remove(position).entry.body {
                drafts.push(draft);
            }
        }
        drafts
    }

    fn read(&mut self, message: u64) {
        let Some(position) = self
            .position(message)
            .filter(|position| is_unread(&self.entries[*position]))
        else {
            return;
        };
        if let EntryBody::Message { draft, .. } = self.remove(position).entry.body {
            self.push_message(draft, Reading::Done);
        }
    }

    fn write(&mut self, item: String, text: String) {
        let Some(position) = self.position_of_item(&item) else {
            let id = self.push(EntryBody::Text { text }, item, String::new());
            self.unsaved.insert(id);
            return;
        };
        let entry = &mut self.entries[position].entry;
        if let EntryBody::Text { text: written } = &mut entry.body {
            written.push_str(&text);
            let id = entry.id;
            self.events.push(TranscriptEvent::Append { id, text });
        }
    }

    fn text(&mut self, item: String, text: String) {
        let Some(position) = self.position_of_item(&item) else {
            self.push(EntryBody::Text { text }, item, String::new());
            return;
        };
        let entry = &mut self.entries[position].entry;
        self.unsaved.remove(&entry.id);
        entry.body = EntryBody::Text { text };
        self.publish(position);
    }

    fn step(&mut self, item: String, step: Step, detail: String) {
        let body = EntryBody::Step { step };
        let Some(position) = self.position_of_item(&item) else {
            self.push(body, item, detail);
            return;
        };
        let record = &mut self.entries[position];
        record.entry.body = body;
        record.detail = detail;
        self.publish(position);
    }

    fn ask(&mut self, item: String, questions: Vec<Question>) {
        let body = EntryBody::Question {
            questions,
            answers: Vec::new(),
            is_open: true,
        };
        self.push(body, item, String::new());
    }

    fn anchor(&mut self, at: String) {
        let Some(record) = self.turns.last_mut() else {
            return;
        };
        let first = record
            .anchors
            .take()
            .map_or_else(|| at.clone(), |anchors| anchors.first);
        record.anchors = Some(Anchors { first, last: at });
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Reading {
    Waiting,
    Done,
}

fn question_of(record: &EntryRecord) -> Option<Latest> {
    match &record.entry.body {
        EntryBody::Question { questions, .. } => Some(Latest::Question {
            entry: record.entry.id,
            questions: questions.clone(),
        }),
        _ => None,
    }
}

fn totals_of(changes: &[FileChange]) -> ChangeTotals {
    ChangeTotals {
        files: u32::try_from(changes.len()).unwrap_or(u32::MAX),
        added: changes.iter().map(|change| change.added).sum(),
        removed: changes.iter().map(|change| change.removed).sum(),
    }
}

fn excerpt(text: &str) -> String {
    let lines: Vec<&str> = text
        .lines()
        .map(str::trim)
        .skip_while(|line| line.is_empty() || line.starts_with(CODE_FENCE))
        .take_while(|line| !line.starts_with(CODE_FENCE) && !line.starts_with(TABLE_EDGE))
        .filter(|line| !line.is_empty())
        .collect();
    let (headings, prose): (Vec<&str>, Vec<&str>) =
        lines.into_iter().partition(|line| line.starts_with('#'));
    let shown = if prose.is_empty() { headings } else { prose };
    let plain: Vec<&str> = shown.into_iter().map(without_marker).collect();
    clipped(&plain.join(" "), REPLY_MAX_CHARS)
}

fn without_marker(line: &str) -> &str {
    let line = line.trim_start_matches('#').trim_start();
    LINE_MARKERS
        .iter()
        .find_map(|marker| line.strip_prefix(marker))
        .unwrap_or(line)
}

fn clipped(text: &str, max_chars: usize) -> String {
    match text.char_indices().nth(max_chars) {
        Some((end, _)) => format!("{}…", text[..end].trim_end()),
        None => text.to_owned(),
    }
}

fn is_unread(record: &EntryRecord) -> bool {
    matches!(record.entry.body, EntryBody::Message { is_read: false, .. })
}

fn close(entry: &mut Entry, final_status: StepStatus, at_ms: u64) -> bool {
    match &mut entry.body {
        EntryBody::Step { step } if step.status == StepStatus::Running && !step.is_background => {
            step.status = final_status;
            if let Some(subagent) = &mut step.subagent {
                subagent.ended_at_ms = Some(at_ms);
                subagent.doing = None;
            }
            true
        }
        EntryBody::Question { is_open, .. } => std::mem::take(is_open),
        _ => false,
    }
}

fn is_running_in_background(step: &Step) -> bool {
    step.is_background && step.status == StepStatus::Running
}

#[cfg(test)]
mod tests {
    use mino_proto::{Action, QuestionOption};

    use super::*;

    fn draft(text: &str) -> Draft {
        Draft {
            text: text.into(),
            attachments: Vec::new(),
        }
    }

    fn ended(outcome: Outcome, paths: &[&str]) -> Ended {
        Ended {
            at_ms: 20,
            outcome,
            after: Some("after".into()),
            changes: paths
                .iter()
                .map(|path| FileChange {
                    path: (*path).to_owned(),
                    added: 1,
                    removed: 0,
                })
                .collect(),
        }
    }

    fn turn(conversation: &mut Conversation, text: &str, tree: &str, paths: &[&str]) {
        conversation.begin_turn(10, Some(tree.into()), Reading::Done);
        conversation.say(draft(text));
        conversation.apply(Output::Anchored {
            at: format!("{text}-first"),
        });
        conversation.apply(Output::Anchored {
            at: format!("{text}-last"),
        });
        conversation.finish(ended(Outcome::Done, paths));
    }

    fn said(text: &str) -> Output {
        Output::Said {
            item: text.into(),
            text: text.into(),
        }
    }

    fn texts(conversation: &Conversation) -> Vec<String> {
        conversation
            .entries
            .iter()
            .map(|record| match &record.entry.body {
                EntryBody::Message { draft, is_read } => format!("me:{}:{is_read}", draft.text),
                EntryBody::Text { text } => text.clone(),
                EntryBody::Images { images } => format!("images:{}", images.len()),
                EntryBody::Step { step } => format!("{:?}", step.status),
                EntryBody::Question { is_open, .. } => format!("question:{is_open}"),
            })
            .collect()
    }

    fn running_step() -> Output {
        Output::Stepped {
            item: "t1".into(),
            step: Step {
                action: Action::Run,
                target: "make".into(),
                status: StepStatus::Running,
                added: 0,
                removed: 0,
                subagent: None,
                is_background: false,
            },
            detail: "$ make".into(),
        }
    }

    fn in_background(status: StepStatus) -> Output {
        let Output::Stepped { item, step, detail } = running_step() else {
            unreachable!("the step is a step");
        };
        let step = Step {
            status,
            is_background: true,
            ..step
        };
        Output::Stepped { item, step, detail }
    }

    #[test]
    fn background_steps_outlive_their_turn() {
        let mut conversation = Conversation::default();
        conversation.begin_turn(10, None, Reading::Done);
        conversation.apply(in_background(StepStatus::Running));
        assert_eq!(conversation.latest(), None);
        conversation.finish(ended(Outcome::Done, &[]));
        assert_eq!(texts(&conversation), ["Running"]);
        conversation.settle(in_background(StepStatus::Failed));
        assert_eq!(texts(&conversation), ["Failed"]);
    }

    #[test]
    fn background_steps_stop_with_the_agent() {
        let mut conversation = Conversation::default();
        conversation.begin_turn(10, None, Reading::Done);
        conversation.apply(in_background(StepStatus::Running));
        conversation.finish(ended(Outcome::Done, &[]));
        conversation.stop_background();
        assert_eq!(texts(&conversation), ["Stopped"]);
    }

    #[test]
    fn a_woken_turn_tells_what_woke_it() {
        let mut conversation = Conversation::default();
        let by = EndedTask {
            title: "Build".into(),
            status: StepStatus::Failed,
        };
        conversation.wake(10, None, by.clone());
        let TranscriptEvent::Snapshot { turns, .. } = conversation.snapshot() else {
            panic!("expected a snapshot");
        };
        assert_eq!(turns[0].woken_by, Some(by));
    }

    #[test]
    fn read_messages_move_to_where_the_agent_read_them() {
        let mut conversation = Conversation::default();
        conversation.begin_turn(10, None, Reading::Done);
        conversation.say(draft("start"));
        let waiting = conversation.say(draft("wait"));
        conversation.apply(said("working"));
        assert_eq!(
            texts(&conversation),
            ["me:start:true", "me:wait:false", "working"]
        );
        conversation.apply(Output::Read { message: waiting });
        conversation.apply(said("done"));
        assert_eq!(
            texts(&conversation),
            ["me:start:true", "working", "me:wait:true", "done"]
        );
    }

    #[test]
    fn unread_messages_come_back_as_one_draft() {
        let mut conversation = Conversation::default();
        conversation.begin_turn(10, None, Reading::Done);
        conversation.say(draft("start"));
        conversation.say(draft("one"));
        conversation.say(draft("two"));
        assert_eq!(conversation.withdraw_unread().text, "one\ntwo");
        assert_eq!(texts(&conversation), ["me:start:true"]);
        assert!(!conversation.has_unread());
    }

    #[test]
    fn messages_left_unread_begin_the_next_turn() {
        let mut conversation = Conversation::default();
        conversation.begin_turn(10, None, Reading::Done);
        conversation.say(draft("start"));
        conversation.say(draft("late"));
        conversation.finish(ended(Outcome::Done, &[]));
        assert!(conversation.has_unread());
        conversation.begin_turn(30, None, Reading::Done);
        assert_eq!(texts(&conversation), ["me:start:true", "me:late:true"]);
        assert_eq!(conversation.entries[1].entry.turn, 2);
    }

    #[test]
    fn streamed_text_is_sent_as_it_grows_and_saved_at_the_end() {
        let mut conversation = Conversation::default();
        conversation.begin_turn(10, None, Reading::Done);
        conversation.take_events();
        for text in ["He", "llo"] {
            conversation.apply(Output::Wrote {
                item: "a".into(),
                text: text.into(),
            });
        }
        let events = conversation.take_events();
        assert!(matches!(events[0], TranscriptEvent::Entry { .. }));
        assert!(matches!(&events[1], TranscriptEvent::Append { text, .. } if text == "llo"));
        assert_eq!(conversation.record_of(&events[1]), None);

        conversation.finish(ended(Outcome::Stopped, &[]));
        let events = conversation.take_events();
        let saved = conversation.record_of(&events[0]);
        assert!(matches!(
            saved,
            Some(Record::Entry(EntryRecord { entry: Entry { body: EntryBody::Text { text }, .. }, .. })) if text == "Hello"
        ));
    }

    #[test]
    fn stopping_closes_steps_and_questions() {
        let mut conversation = Conversation::default();
        conversation.begin_turn(10, None, Reading::Done);
        conversation.apply(running_step());
        conversation.apply(Output::Asked {
            item: "q".into(),
            questions: Vec::new(),
        });
        assert_eq!(conversation.status(), SessionStatus::Question);
        conversation.finish(ended(Outcome::Stopped, &[]));
        assert_eq!(texts(&conversation), ["Stopped", "question:false"]);
        assert_eq!(conversation.status(), SessionStatus::Idle);
    }

    #[test]
    fn the_latest_news_follows_the_turn() {
        let mut conversation = Conversation::default();
        assert_eq!(conversation.latest(), None);
        conversation.begin_turn(10, None, Reading::Done);
        assert_eq!(conversation.latest(), None);
        conversation.apply(running_step());
        assert!(matches!(
            conversation.latest(),
            Some(Latest::Step { step }) if step.target == "make"
        ));
        conversation.apply(Output::Asked {
            item: "q".into(),
            questions: Vec::new(),
        });
        assert!(matches!(
            conversation.latest(),
            Some(Latest::Question { entry: 2, .. })
        ));
        conversation.answer(2, Vec::new()).unwrap();
        conversation.apply(said(
            "## Fixed\n\nTotals round once.\n```rust\nlet a = 1;\n```",
        ));
        conversation.finish(ended(Outcome::Done, &["a", "b"]));
        assert_eq!(
            conversation.latest(),
            Some(Latest::Reply {
                text: "Totals round once.".into(),
                changes: ChangeTotals {
                    files: 2,
                    added: 2,
                    removed: 0,
                },
            })
        );
        conversation.begin_turn(30, None, Reading::Done);
        conversation.finish(ended(
            Outcome::Failed {
                message: "out of credits".into(),
            },
            &[],
        ));
        assert_eq!(
            conversation.latest(),
            Some(Latest::Failure {
                message: "out of credits".into(),
            })
        );
    }

    #[test]
    fn long_replies_are_cut_for_the_session_list() {
        let cut = excerpt(&"가".repeat(REPLY_MAX_CHARS + 1));
        assert_eq!(cut.chars().count(), REPLY_MAX_CHARS + 1);
        assert!(cut.ends_with('…'));
        assert_eq!(excerpt("```\nonly code\n```"), "only code");
    }

    #[test]
    fn session_list_previews_leave_out_markdown_structure() {
        assert_eq!(
            excerpt("# Shop\n\nA **tiny** library.\n\n- fast\n> quoted\n\n| a | b |\n|---|---|"),
            "A **tiny** library. fast quoted"
        );
        assert_eq!(excerpt("## Done\n\n| a |\n|---|"), "Done");
    }

    #[test]
    fn questions_are_answered_once() {
        let mut conversation = Conversation::default();
        conversation.begin_turn(10, None, Reading::Done);
        conversation.apply(Output::Asked {
            item: "q".into(),
            questions: vec![Question {
                text: "Which size?".into(),
                options: vec![QuestionOption {
                    label: "Large".into(),
                    description: String::new(),
                }],
                is_multiple: false,
            }],
        });
        let answer = conversation.answer(1, vec!["Large".into()]).unwrap();
        assert_eq!(answer.item, "q");
        assert_eq!(conversation.status(), SessionStatus::Working);
        assert!(conversation.answer(1, vec!["Large".into()]).is_none());
    }

    #[test]
    fn undo_restores_each_file_to_before_its_first_change() {
        let mut conversation = Conversation::default();
        turn(&mut conversation, "one", "t1", &["a"]);
        turn(&mut conversation, "two", "t2", &["a", "b"]);
        turn(&mut conversation, "three", "t3", &["b", "c"]);
        assert_eq!(
            conversation.restores(2),
            [
                Restore {
                    tree: "t2".into(),
                    paths: vec!["a".into(), "b".into()]
                },
                Restore {
                    tree: "t3".into(),
                    paths: vec!["c".into()]
                },
            ]
        );
        let undone = conversation.undo(2).unwrap();
        assert_eq!(undone.draft.text, "two");
        assert_eq!(undone.last_kept.as_deref(), Some("one-last"));
        assert_eq!(undone.first_removed.as_deref(), Some("two-first"));
        assert_eq!(texts(&conversation), ["me:one:true"]);
    }

    fn long_turn(conversation: &mut Conversation, entries: usize) {
        conversation.begin_turn(10, None, Reading::Done);
        conversation.say(draft("go"));
        for index in 1..entries {
            conversation.apply(Output::Said {
                item: format!("{}-{index}", conversation.last_turn),
                text: "line".into(),
            });
        }
        conversation.finish(ended(Outcome::Done, &[]));
    }

    fn turn_ids(history: &History) -> Vec<u64> {
        history.turns.iter().map(|turn| turn.id).collect()
    }

    #[test]
    fn snapshots_hold_whole_recent_turns_within_the_budget() {
        let mut conversation = Conversation::default();
        for _ in 0..5 {
            long_turn(&mut conversation, 100);
        }
        let TranscriptEvent::Snapshot {
            entries,
            turns,
            has_earlier,
        } = conversation.snapshot()
        else {
            panic!("expected a snapshot");
        };
        assert_eq!(turns.iter().map(|turn| turn.id).collect::<Vec<_>>(), [4, 5]);
        assert_eq!(entries.len(), 200);
        assert!(entries.iter().all(|entry| entry.turn >= 4));
        assert!(has_earlier);
    }

    #[test]
    fn history_pages_back_until_the_first_turn() {
        let mut conversation = Conversation::default();
        for _ in 0..5 {
            long_turn(&mut conversation, 100);
        }
        let page = conversation.history(4);
        assert_eq!(turn_ids(&page), [2, 3]);
        assert!(page.has_earlier);
        let last = conversation.history(2);
        assert_eq!(turn_ids(&last), [1]);
        assert_eq!(last.entries.len(), 100);
        assert!(!last.has_earlier);
    }

    #[test]
    fn a_turn_larger_than_the_budget_is_kept_whole() {
        let mut conversation = Conversation::default();
        long_turn(&mut conversation, 10);
        long_turn(&mut conversation, 300);
        let history = conversation.history(u64::MAX);
        assert_eq!(turn_ids(&history), [2]);
        assert_eq!(history.entries.len(), 300);
        assert!(history.has_earlier);
    }

    #[test]
    fn conversations_load_back_from_their_records() {
        let mut conversation = Conversation::default();
        turn(&mut conversation, "one", "t1", &["a"]);
        conversation.begin_turn(30, None, Reading::Done);
        conversation.say(draft("two"));
        let waiting = conversation.say(draft("wait"));
        conversation.apply(running_step());
        conversation.apply(Output::Read { message: waiting });
        let events = conversation.take_events();
        let records: Vec<Record> = events
            .iter()
            .filter_map(|event| conversation.record_of(event))
            .collect();
        let saved = serde_json::to_string(&records).unwrap();
        let loaded = Conversation::load(serde_json::from_str(&saved).unwrap());
        assert_eq!(loaded.snapshot(), conversation.snapshot());
        assert_eq!(loaded.detail(4), Some("$ make"));
        assert_eq!(loaded.trees(1), Some(("t1", "after")));
    }
}
