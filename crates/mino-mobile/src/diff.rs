use mino_proto::FileDiff;

use crate::highlight::{self, CodeLine, CodeSpan, SyntaxRole};

#[derive(Debug, Clone, PartialEq, Eq, uniffi::Record)]
pub struct DiffFile {
    pub path: String,
    pub added: u32,
    pub removed: u32,
    pub hunks: Vec<DiffHunk>,
}

#[derive(Debug, Clone, PartialEq, Eq, uniffi::Record)]
pub struct DiffHunk {
    pub hidden_before: u32,
    pub context: String,
    pub lines: Vec<DiffLine>,
}

#[derive(Debug, Clone, PartialEq, Eq, uniffi::Record)]
pub struct DiffLine {
    pub kind: DiffKind,
    pub old_number: Option<u32>,
    pub new_number: Option<u32>,
    pub spans: Vec<DiffSpan>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, uniffi::Enum)]
pub enum DiffKind {
    Context,
    Added,
    Removed,
}

#[derive(Debug, Clone, PartialEq, Eq, uniffi::Record)]
pub struct DiffSpan {
    pub text: String,
    pub role: Option<SyntaxRole>,
    pub is_changed: bool,
}

pub fn file_of(diff: FileDiff) -> DiffFile {
    let language = diff
        .change
        .path
        .rsplit_once('.')
        .map(|(_, extension)| extension);
    let mut hunks = parse(&diff.diff);
    let mut sides = Sides::highlighted(&hunks, language);
    let hunks = hunks
        .iter_mut()
        .map(|hunk| hunk.finish(&mut sides))
        .collect();
    DiffFile {
        path: diff.change.path,
        added: diff.change.added,
        removed: diff.change.removed,
        hunks,
    }
}

#[derive(Debug)]
struct RawHunk {
    hidden_before: u32,
    old_start: u32,
    new_start: u32,
    context: String,
    lines: Vec<(DiffKind, String)>,
}

#[derive(Debug)]
struct Sides {
    old: std::vec::IntoIter<CodeLine>,
    new: std::vec::IntoIter<CodeLine>,
}

impl Sides {
    fn highlighted(hunks: &[RawHunk], language: Option<&str>) -> Self {
        let side = |skipped: DiffKind| {
            let text = hunks
                .iter()
                .flat_map(|hunk| &hunk.lines)
                .filter(|(kind, _)| *kind != skipped)
                .map(|(_, text)| text.as_str())
                .collect::<Vec<_>>()
                .join("\n");
            language
                .and_then(|language| highlight::highlight(language, &text))
                .unwrap_or_else(|| highlight::plain(&text))
                .into_iter()
        };
        Self {
            old: side(DiffKind::Added),
            new: side(DiffKind::Removed),
        }
    }

    fn next(&mut self, kind: DiffKind) -> Vec<CodeSpan> {
        let line = match kind {
            DiffKind::Context => {
                self.old.next();
                self.new.next()
            }
            DiffKind::Added => self.new.next(),
            DiffKind::Removed => self.old.next(),
        };
        line.map_or_else(Vec::new, |line| line.spans)
    }
}

impl RawHunk {
    fn finish(&mut self, sides: &mut Sides) -> DiffHunk {
        let mut old = self.old_start;
        let mut new = self.new_start;
        let mut lines: Vec<DiffLine> = Vec::with_capacity(self.lines.len());
        for (kind, _) in &self.lines {
            let (old_number, new_number) = match kind {
                DiffKind::Context => (Some(old), Some(new)),
                DiffKind::Added => (None, Some(new)),
                DiffKind::Removed => (Some(old), None),
            };
            old += u32::from(old_number.is_some());
            new += u32::from(new_number.is_some());
            lines.push(DiffLine {
                kind: *kind,
                old_number,
                new_number,
                spans: plain_spans(sides.next(*kind)),
            });
        }
        mark_changes(&self.lines, &mut lines);
        DiffHunk {
            hidden_before: self.hidden_before,
            context: std::mem::take(&mut self.context),
            lines,
        }
    }
}

fn parse(diff: &str) -> Vec<RawHunk> {
    let mut hunks: Vec<RawHunk> = Vec::new();
    let mut shown_until = 1;
    for line in diff.lines() {
        if let Some(header) = Header::parse(line) {
            hunks.push(RawHunk {
                hidden_before: header.new_start.saturating_sub(shown_until),
                old_start: header.old_start,
                new_start: header.new_start,
                context: header.context,
                lines: Vec::new(),
            });
            shown_until = header.new_start + header.new_count;
            continue;
        }
        let Some(hunk) = hunks.last_mut() else {
            continue;
        };
        let kind = match line.chars().next() {
            Some('+') => DiffKind::Added,
            Some('-') => DiffKind::Removed,
            Some(' ') | None => DiffKind::Context,
            Some(_) => continue,
        };
        hunk.lines
            .push((kind, line.get(1..).unwrap_or_default().to_owned()));
    }
    hunks
}

#[derive(Debug)]
struct Header {
    old_start: u32,
    new_start: u32,
    new_count: u32,
    context: String,
}

impl Header {
    fn parse(line: &str) -> Option<Self> {
        let rest = line.strip_prefix("@@ -")?;
        let (ranges, context) = rest.split_once(" @@")?;
        let (old, new) = ranges.split_once(" +")?;
        let (old_start, _) = range(old)?;
        let (new_start, new_count) = range(new)?;
        Some(Self {
            old_start,
            new_start,
            new_count,
            context: context.trim().to_owned(),
        })
    }
}

fn range(text: &str) -> Option<(u32, u32)> {
    match text.split_once(',') {
        Some((start, count)) => Some((start.parse().ok()?, count.parse().ok()?)),
        None => Some((text.parse().ok()?, 1)),
    }
}

fn plain_spans(spans: Vec<CodeSpan>) -> Vec<DiffSpan> {
    spans
        .into_iter()
        .map(|span| DiffSpan {
            text: span.text,
            role: span.role,
            is_changed: false,
        })
        .collect()
}

fn mark_changes(raw: &[(DiffKind, String)], lines: &mut [DiffLine]) {
    let mut index = 0;
    while index < raw.len() {
        let removed = run_length(raw, index, DiffKind::Removed);
        let added = run_length(raw, index + removed, DiffKind::Added);
        if removed > 0 && removed == added {
            for offset in 0..removed {
                let (old, new) = (index + offset, index + removed + offset);
                let (prefix, suffix) = common_ends(&raw[old].1, &raw[new].1);
                if prefix + suffix > 0 {
                    emphasize(&mut lines[old], prefix, suffix);
                    emphasize(&mut lines[new], prefix, suffix);
                }
            }
        }
        index += (removed + added).max(1);
    }
}

fn run_length(raw: &[(DiffKind, String)], start: usize, kind: DiffKind) -> usize {
    raw.get(start..).map_or(0, |rest| {
        rest.iter().take_while(|(known, _)| *known == kind).count()
    })
}

fn common_ends(old: &str, new: &str) -> (usize, usize) {
    let prefix = old
        .chars()
        .zip(new.chars())
        .take_while(|(left, right)| left == right)
        .count();
    let limit = old.chars().count().min(new.chars().count()) - prefix;
    let suffix = old
        .chars()
        .rev()
        .zip(new.chars().rev())
        .take(limit)
        .take_while(|(left, right)| left == right)
        .count();
    (prefix, suffix)
}

fn emphasize(line: &mut DiffLine, prefix: usize, suffix: usize) {
    let length: usize = line
        .spans
        .iter()
        .map(|span| span.text.chars().count())
        .sum();
    let end = length.saturating_sub(suffix);
    if prefix >= end {
        return;
    }
    let mut spans = Vec::with_capacity(line.spans.len() + 2);
    let mut start = 0;
    for span in std::mem::take(&mut line.spans) {
        let count = span.text.chars().count();
        let cuts = [
            prefix.clamp(start, start + count),
            end.clamp(start, start + count),
        ];
        let mut from = start;
        for to in cuts.into_iter().chain([start + count]) {
            if to > from {
                spans.push(DiffSpan {
                    text: span
                        .text
                        .chars()
                        .skip(from - start)
                        .take(to - from)
                        .collect(),
                    role: span.role,
                    is_changed: from >= prefix && to <= end,
                });
                from = to;
            }
        }
        start += count;
    }
    line.spans = spans;
}
