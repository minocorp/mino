use std::collections::{BTreeMap, HashSet};

use mino_proto::{
    Action, Draft, EndedTask, Entry, EntryBody, FileChange, Outcome, Question, ShownImage, Step,
    StepStatus, Turn,
};

use crate::transcript::{Changed, Transcript};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TurnOutline {
    pub id: u64,
    pub started_at_ms: u64,
    pub woken_by: Option<EndedTask>,
    pub rows: Vec<Row>,
    pub waiting: Vec<Message>,
    pub running: Option<StepRow>,
    pub question: Option<OpenQuestion>,
    pub ending: Option<Ending>,
    pub shows_stopped: bool,
    pub changes: Vec<FileChange>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Row {
    Message {
        message: Message,
        opens_turn: bool,
    },
    Text {
        id: u64,
        text: String,
    },
    Steps {
        id: u64,
        groups: Vec<StepGroup>,
    },
    Agents {
        id: u64,
        steps: Vec<StepRow>,
    },
    Images {
        id: u64,
        images: Vec<ShownImage>,
    },
    Asked {
        id: u64,
        answered: Vec<Asked>,
    },
    Work {
        id: u64,
        label: WorkLabel,
        blocks: Vec<WorkBlock>,
    },
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum WorkBlock {
    Text { id: u64, text: String },
    Steps { id: u64, groups: Vec<StepGroup> },
    Agents { id: u64, steps: Vec<StepRow> },
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum StepGroup {
    Single { step: StepRow },
    Looked { id: u64, steps: Vec<StepRow> },
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StepRow {
    pub id: u64,
    pub step: Step,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Message {
    pub id: u64,
    pub draft: Draft,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Asked {
    pub question: String,
    pub answer: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OpenQuestion {
    pub entry: u64,
    pub questions: Vec<Question>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum WorkLabel {
    Summary { summary: StepSummary },
    Worked { duration_ms: u64 },
    Stopped,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct StepSummary {
    pub edited: u32,
    pub ran: u32,
    pub read: u32,
    pub searched: u32,
    pub browsed: u32,
    pub used: u32,
    pub delegated: u32,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Ending {
    Done { duration_ms: u64 },
    Stopped,
    Failed { message: String },
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct OutlineChange {
    pub turns: Vec<TurnOutline>,
    pub removed: Vec<u64>,
}

#[derive(Debug, Clone, Default)]
pub struct Outline {
    turns: BTreeMap<u64, TurnOutline>,
}

impl Outline {
    pub fn update(&mut self, transcript: &Transcript, changed: &Changed) -> OutlineChange {
        let ids: Vec<u64> = match changed {
            Changed::All => {
                let mut ids: Vec<u64> = transcript.entries.iter().map(|entry| entry.turn).collect();
                ids.extend(self.turns.keys());
                ids.extend(
                    transcript
                        .turns
                        .iter()
                        .filter(|turn| turn.woken_by.is_some())
                        .map(|turn| turn.id),
                );
                ids.sort_unstable();
                ids.dedup();
                ids
            }
            Changed::Turns(ids) => ids.iter().copied().collect(),
        };
        let mut change = OutlineChange::default();
        for id in ids {
            let entries: Vec<&Entry> = transcript
                .entries
                .iter()
                .filter(|entry| entry.turn == id)
                .collect();
            let turn = transcript
                .turns
                .binary_search_by_key(&id, |turn| turn.id)
                .ok()
                .map(|index| &transcript.turns[index]);
            if entries.is_empty() && turn.is_none_or(|turn| turn.woken_by.is_none()) {
                if self.turns.remove(&id).is_some() {
                    change.removed.push(id);
                }
                continue;
            }
            let outlined = outline_turn(id, &entries, turn);
            if self.turns.get(&id) != Some(&outlined) {
                self.turns.insert(id, outlined.clone());
                change.turns.push(outlined);
            }
        }
        change
    }

    pub fn turns(&self) -> impl Iterator<Item = &TurnOutline> {
        self.turns.values()
    }
}

pub fn summary_of<'a>(steps: impl IntoIterator<Item = &'a Step>) -> StepSummary {
    let mut summary = StepSummary::default();
    let mut targets: HashSet<(Action, &str)> = HashSet::new();
    for step in steps {
        if step.subagent.is_some() {
            summary.delegated += 1;
            continue;
        }
        let is_new = targets.insert((step.action, step.target.as_str()));
        let count = match step.action {
            Action::Edit if is_new => &mut summary.edited,
            Action::Read if is_new => &mut summary.read,
            Action::Use if is_new => &mut summary.used,
            Action::Run => &mut summary.ran,
            Action::Search => &mut summary.searched,
            Action::Browse => &mut summary.browsed,
            Action::Edit | Action::Read | Action::Use => continue,
        };
        *count += 1;
    }
    summary
}

#[derive(Debug)]
struct Section<'a> {
    opening: Option<&'a Entry>,
    work: Vec<&'a Entry>,
}

fn outline_turn(id: u64, entries: &[&Entry], turn: Option<&Turn>) -> TurnOutline {
    let (waiting, rest): (Vec<&Entry>, Vec<&Entry>) =
        entries.iter().copied().partition(|entry| is_waiting(entry));
    let sections = sections_of(&rest);
    let last = sections.len().saturating_sub(1);
    let mut rows = Vec::new();
    for (index, section) in sections.iter().enumerate() {
        rows.extend(opening_rows(section.opening, index == 0));
        if index == last {
            rows.extend(last_rows(&section.work, turn));
        } else {
            rows.extend(folded_rows(&section.work, None));
        }
    }
    let ending = turn.and_then(ending_of);
    let has_work = rows.iter().any(|row| matches!(row, Row::Work { .. }));
    TurnOutline {
        id,
        started_at_ms: turn.map_or(0, |turn| turn.started_at_ms),
        woken_by: turn.and_then(|turn| turn.woken_by.clone()),
        running: sections
            .last()
            .and_then(|section| running_of(&section.work))
            .or_else(|| running_agent_of(&rest)),
        question: entries.iter().rev().find_map(|entry| open_question(entry)),
        shows_stopped: ending == Some(Ending::Stopped) && !has_work,
        changes: turn.map_or_else(Vec::new, |turn| turn.changes.clone()),
        waiting: waiting.into_iter().filter_map(message_of).collect(),
        ending,
        rows,
    }
}

fn sections_of<'a>(entries: &[&'a Entry]) -> Vec<Section<'a>> {
    let mut sections: Vec<Section<'a>> = Vec::new();
    for entry in entries {
        let opens = matches!(
            entry.body,
            EntryBody::Message { .. } | EntryBody::Question { .. }
        );
        match sections.last_mut() {
            Some(section) if !opens => section.work.push(entry),
            _ if opens => sections.push(Section {
                opening: Some(entry),
                work: Vec::new(),
            }),
            _ => sections.push(Section {
                opening: None,
                work: vec![entry],
            }),
        }
    }
    sections
}

fn opening_rows(opening: Option<&Entry>, opens_turn: bool) -> Vec<Row> {
    let Some(entry) = opening else {
        return Vec::new();
    };
    match &entry.body {
        EntryBody::Message { draft, .. } => vec![Row::Message {
            message: Message {
                id: entry.id,
                draft: draft.clone(),
            },
            opens_turn,
        }],
        EntryBody::Question {
            questions,
            answers,
            is_open: false,
        } => vec![Row::Asked {
            id: entry.id,
            answered: questions
                .iter()
                .enumerate()
                .map(|(index, question)| Asked {
                    question: question.text.clone(),
                    answer: answers
                        .get(index)
                        .filter(|answer| !answer.is_empty())
                        .cloned(),
                })
                .collect(),
        }],
        EntryBody::Question { .. }
        | EntryBody::Text { .. }
        | EntryBody::Images { .. }
        | EntryBody::Step { .. } => Vec::new(),
    }
}

fn last_rows(work: &[&Entry], turn: Option<&Turn>) -> Vec<Row> {
    let Some(end) = turn.and_then(|turn| turn.end.as_ref()) else {
        let settled: Vec<&Entry> = work
            .iter()
            .copied()
            .filter(|entry| !is_running(entry) || is_agent(entry))
            .collect();
        return rows_of(&settled);
    };
    let label = match &end.outcome {
        Outcome::Stopped => WorkLabel::Stopped,
        Outcome::Done | Outcome::Failed { .. } => WorkLabel::Worked {
            duration_ms: end
                .at_ms
                .saturating_sub(turn.map_or(end.at_ms, |turn| turn.started_at_ms)),
        },
    };
    folded_rows(work, Some(label))
}

fn folded_rows(work: &[&Entry], label: Option<WorkLabel>) -> Vec<Row> {
    let (active, work): (Vec<&Entry>, Vec<&Entry>) = work
        .iter()
        .copied()
        .partition(|entry| is_running(entry) && is_agent(entry));
    let active = rows_of(&active);
    let Some(last_step) = work.iter().rposition(|entry| step_of(entry).is_some()) else {
        return rows_of(&work).into_iter().chain(active).collect();
    };
    let (folded, after) = work.split_at(last_step + 1);
    let (shown, folded): (Vec<&Entry>, Vec<&Entry>) =
        folded.iter().copied().partition(|entry| is_shown(entry));
    let label = label.unwrap_or_else(|| WorkLabel::Summary {
        summary: summary_of(folded.iter().filter_map(|entry| step_of(entry))),
    });
    let mut rows = vec![Row::Work {
        id: folded[0].id,
        label,
        blocks: blocks_of(&folded),
    }];
    rows.extend(rows_of(&shown));
    rows.extend(rows_of(after));
    rows.extend(active);
    rows
}

fn blocks_of(work: &[&Entry]) -> Vec<WorkBlock> {
    let mut blocks = Vec::new();
    let mut steps: Vec<StepRow> = Vec::new();
    for entry in work {
        if let Some(step) = step_of(entry) {
            let row = StepRow {
                id: entry.id,
                step: step.clone(),
            };
            if step.subagent.is_none() {
                steps.push(row);
                continue;
            }
            flush_steps(&mut blocks, &mut steps);
            match blocks.last_mut() {
                Some(WorkBlock::Agents { steps, .. }) => steps.push(row),
                _ => blocks.push(WorkBlock::Agents {
                    id: row.id,
                    steps: vec![row],
                }),
            }
        } else if let EntryBody::Text { text } = &entry.body {
            flush_steps(&mut blocks, &mut steps);
            blocks.push(WorkBlock::Text {
                id: entry.id,
                text: text.clone(),
            });
        }
    }
    flush_steps(&mut blocks, &mut steps);
    blocks
}

fn flush_steps(blocks: &mut Vec<WorkBlock>, steps: &mut Vec<StepRow>) {
    let Some(first) = steps.first() else {
        return;
    };
    blocks.push(WorkBlock::Steps {
        id: first.id,
        groups: groups_of(std::mem::take(steps)),
    });
}

fn groups_of(steps: Vec<StepRow>) -> Vec<StepGroup> {
    let mut groups: Vec<StepGroup> = Vec::new();
    for row in steps {
        let looks = matches!(row.step.action, Action::Read | Action::Search);
        match groups.last_mut() {
            Some(StepGroup::Looked { steps, .. }) if looks => steps.push(row),
            _ if looks => groups.push(StepGroup::Looked {
                id: row.id,
                steps: vec![row],
            }),
            _ => groups.push(StepGroup::Single { step: row }),
        }
    }
    groups
}

fn rows_of(work: &[&Entry]) -> Vec<Row> {
    let mut rows = Vec::new();
    for run in work.chunk_by(|left, right| !is_shown(left) && !is_shown(right)) {
        if let EntryBody::Images { images } = &run[0].body {
            rows.push(Row::Images {
                id: run[0].id,
                images: images.clone(),
            });
        } else {
            rows.extend(blocks_of(run).into_iter().map(row_of_block));
        }
    }
    rows
}

fn row_of_block(block: WorkBlock) -> Row {
    match block {
        WorkBlock::Text { id, text } => Row::Text { id, text },
        WorkBlock::Steps { id, groups } => Row::Steps { id, groups },
        WorkBlock::Agents { id, steps } => Row::Agents { id, steps },
    }
}

fn ending_of(turn: &Turn) -> Option<Ending> {
    let end = turn.end.as_ref()?;
    Some(match &end.outcome {
        Outcome::Done => Ending::Done {
            duration_ms: end.at_ms.saturating_sub(turn.started_at_ms),
        },
        Outcome::Stopped => Ending::Stopped,
        Outcome::Failed { message } => Ending::Failed {
            message: message.clone(),
        },
    })
}

fn running_of(work: &[&Entry]) -> Option<StepRow> {
    let running = |entry: &&&Entry| is_running(entry) && !is_agent(entry);
    row_of(work.iter().rfind(running)?)
}

fn running_agent_of(work: &[&Entry]) -> Option<StepRow> {
    let running = |entry: &&&Entry| is_running(entry) && is_agent(entry);
    row_of(work.iter().rfind(running)?)
}

fn row_of(entry: &Entry) -> Option<StepRow> {
    Some(StepRow {
        id: entry.id,
        step: step_of(entry)?.clone(),
    })
}

fn open_question(entry: &Entry) -> Option<OpenQuestion> {
    match &entry.body {
        EntryBody::Question {
            questions,
            is_open: true,
            ..
        } => Some(OpenQuestion {
            entry: entry.id,
            questions: questions.clone(),
        }),
        _ => None,
    }
}

fn message_of(entry: &Entry) -> Option<Message> {
    match &entry.body {
        EntryBody::Message { draft, .. } => Some(Message {
            id: entry.id,
            draft: draft.clone(),
        }),
        _ => None,
    }
}

fn step_of(entry: &Entry) -> Option<&Step> {
    match &entry.body {
        EntryBody::Step { step } => Some(step),
        _ => None,
    }
}

fn is_shown(entry: &Entry) -> bool {
    matches!(entry.body, EntryBody::Images { .. })
}

fn is_running(entry: &Entry) -> bool {
    step_of(entry).is_some_and(|step| step.status == StepStatus::Running && !step.is_background)
}

fn is_agent(entry: &Entry) -> bool {
    step_of(entry).is_some_and(|step| step.subagent.is_some())
}

fn is_waiting(entry: &Entry) -> bool {
    matches!(entry.body, EntryBody::Message { is_read: false, .. })
}

#[cfg(test)]
mod tests {
    use mino_proto::Subagent;

    use super::*;

    fn message(id: u64, text: &str) -> Entry {
        let draft = Draft {
            text: text.into(),
            attachments: Vec::new(),
        };
        entry(
            id,
            EntryBody::Message {
                draft,
                is_read: true,
            },
        )
    }

    fn agent(id: u64, status: StepStatus) -> Entry {
        let step = Step {
            action: Action::Use,
            target: format!("agent {id}"),
            status,
            added: 0,
            removed: 0,
            subagent: Some(Subagent {
                id: format!("a{id}"),
                role: None,
                started_at_ms: 1,
                ended_at_ms: None,
                doing: None,
            }),
            is_background: false,
        };
        entry(id, EntryBody::Step { step })
    }

    fn background_command(id: u64) -> Entry {
        let step = Step {
            action: Action::Run,
            target: "bun dev".into(),
            status: StepStatus::Running,
            added: 0,
            removed: 0,
            subagent: None,
            is_background: true,
        };
        entry(id, EntryBody::Step { step })
    }

    fn entry(id: u64, body: EntryBody) -> Entry {
        Entry { id, turn: 1, body }
    }

    fn outlined(entries: &[Entry]) -> TurnOutline {
        let entries: Vec<&Entry> = entries.iter().collect();
        let turn = Turn {
            id: 1,
            started_at_ms: 1,
            end: None,
            changes: Vec::new(),
            woken_by: None,
        };
        outline_turn(1, &entries, Some(&turn))
    }

    fn agents_in(row: &Row) -> Vec<u64> {
        match row {
            Row::Agents { steps, .. } => steps.iter().map(|step| step.id).collect(),
            _ => Vec::new(),
        }
    }

    fn text(id: u64, text: &str) -> Entry {
        entry(id, EntryBody::Text { text: text.into() })
    }

    fn images(id: u64) -> Entry {
        let image = ShownImage {
            id: "i1".into(),
            media_type: "image/png".into(),
            caption: "Home".into(),
            width: 1280,
            height: 800,
        };
        let images = vec![image];
        entry(id, EntryBody::Images { images })
    }

    fn kinds(rows: &[Row]) -> Vec<&'static str> {
        rows.iter()
            .map(|row| match row {
                Row::Message { .. } => "message",
                Row::Text { .. } => "text",
                Row::Steps { .. } => "steps",
                Row::Agents { .. } => "agents",
                Row::Images { .. } => "images",
                Row::Asked { .. } => "asked",
                Row::Work { .. } => "work",
            })
            .collect()
    }

    #[test]
    fn shown_images_leave_the_fold_and_sit_above_the_reply() {
        let entries = [
            message(1, "Go"),
            background_command(2),
            images(3),
            background_command(4),
            text(5, "Done"),
        ];
        let running = outlined(&entries);
        assert_eq!(
            kinds(&running.rows),
            ["message", "steps", "images", "steps", "text"]
        );
        let mut followed = entries.to_vec();
        followed.push(message(6, "Next"));
        let folded = outlined(&followed);
        assert_eq!(
            kinds(&folded.rows),
            ["message", "work", "images", "text", "message"]
        );
    }

    #[test]
    fn every_running_agent_is_listed() {
        let turn = outlined(&[
            message(1, "Go"),
            agent(2, StepStatus::Running),
            agent(3, StepStatus::Running),
        ]);
        assert_eq!(agents_in(&turn.rows[1]), [2, 3]);
        assert_eq!(turn.running.unwrap().id, 3);
    }

    #[test]
    fn background_commands_do_not_hold_the_turn() {
        let turn = outlined(&[message(1, "Go"), background_command(2)]);
        assert!(matches!(&turn.rows[1], Row::Steps { groups, .. } if groups.len() == 1));
        assert_eq!(turn.running, None);
    }

    #[test]
    fn a_woken_turn_is_shown_before_it_says_anything() {
        let by = EndedTask {
            title: "Build".into(),
            status: StepStatus::Done,
        };
        let transcript = Transcript {
            turns: vec![Turn {
                id: 1,
                started_at_ms: 1,
                end: None,
                changes: Vec::new(),
                woken_by: Some(by.clone()),
            }],
            ..Transcript::default()
        };
        let change = Outline::default().update(&transcript, &Changed::All);
        assert_eq!(change.turns[0].woken_by, Some(by));
    }

    #[test]
    fn running_agents_stay_visible_after_another_message() {
        let turn = outlined(&[
            message(1, "Go"),
            agent(2, StepStatus::Done),
            agent(3, StepStatus::Running),
            message(4, "Meanwhile"),
        ]);
        assert!(matches!(
            &turn.rows[1],
            Row::Work { label: WorkLabel::Summary { summary }, .. } if summary.delegated == 1
        ));
        assert_eq!(agents_in(&turn.rows[2]), [3]);
        assert_eq!(turn.running.unwrap().id, 3);
    }
}
