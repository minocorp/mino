use std::collections::BTreeSet;

use mino_proto::{Entry, EntryBody, History, TranscriptEvent, Turn};

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Transcript {
    pub entries: Vec<Entry>,
    pub turns: Vec<Turn>,
    pub has_earlier: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Changed {
    All,
    Turns(BTreeSet<u64>),
}

impl Transcript {
    pub fn apply(&mut self, event: TranscriptEvent) -> Changed {
        match event {
            TranscriptEvent::Snapshot {
                entries,
                turns,
                has_earlier,
            } => {
                self.take_snapshot(entries, turns, has_earlier);
                Changed::All
            }
            TranscriptEvent::Entry { entry } => {
                let turn = entry.turn;
                upsert(&mut self.entries, entry, |entry| entry.id);
                Changed::Turns(BTreeSet::from([turn]))
            }
            TranscriptEvent::Append { id, text } => self.append(id, &text),
            TranscriptEvent::Remove { id } => self.remove(id),
            TranscriptEvent::Turn { turn } => {
                let id = turn.id;
                upsert(&mut self.turns, turn, |turn| turn.id);
                Changed::Turns(BTreeSet::from([id]))
            }
        }
    }

    pub fn add_history(&mut self, history: History) {
        let first = self.first_turn().unwrap_or(u64::MAX);
        let mut entries: Vec<Entry> = history
            .entries
            .into_iter()
            .filter(|entry| entry.turn < first)
            .collect();
        let mut turns: Vec<Turn> = history
            .turns
            .into_iter()
            .filter(|turn| turn.id < first)
            .collect();
        entries.append(&mut self.entries);
        turns.append(&mut self.turns);
        self.entries = entries;
        self.turns = turns;
        self.has_earlier = history.has_earlier;
    }

    pub fn first_turn(&self) -> Option<u64> {
        self.turns.first().map(|turn| turn.id)
    }

    fn take_snapshot(&mut self, entries: Vec<Entry>, turns: Vec<Turn>, has_earlier: bool) {
        let first = turns.first().map(|turn| turn.id);
        let last = self.turns.last().map(|turn| turn.id);
        let joined = match (first, last) {
            (Some(first), Some(last)) if has_earlier && last >= first => Some(first),
            _ => None,
        };
        let Some(first) = joined else {
            *self = Self {
                entries,
                turns,
                has_earlier,
            };
            return;
        };
        self.entries.retain(|entry| entry.turn < first);
        self.entries.extend(entries);
        self.turns.retain(|turn| turn.id < first);
        self.turns.extend(turns);
    }

    fn append(&mut self, id: u64, text: &str) -> Changed {
        let Ok(index) = self.entries.binary_search_by_key(&id, |entry| entry.id) else {
            return Changed::Turns(BTreeSet::new());
        };
        let entry = &mut self.entries[index];
        if let EntryBody::Text { text: known } = &mut entry.body {
            known.push_str(text);
            return Changed::Turns(BTreeSet::from([entry.turn]));
        }
        Changed::Turns(BTreeSet::new())
    }

    fn remove(&mut self, id: u64) -> Changed {
        match self.entries.binary_search_by_key(&id, |entry| entry.id) {
            Ok(index) => Changed::Turns(BTreeSet::from([self.entries.remove(index).turn])),
            Err(_) => Changed::Turns(BTreeSet::new()),
        }
    }
}

fn upsert<T>(items: &mut Vec<T>, item: T, id_of: impl Fn(&T) -> u64) {
    let id = id_of(&item);
    match items.binary_search_by_key(&id, &id_of) {
        Ok(index) => items[index] = item,
        Err(index) => items.insert(index, item),
    }
}
