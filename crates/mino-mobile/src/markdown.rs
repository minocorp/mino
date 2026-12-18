use std::mem;
use std::ops::Range;
use std::sync::{Mutex, PoisonError};

use pulldown_cmark::{CodeBlockKind, Event, HeadingLevel, Options, Parser, Tag, TagEnd};

use crate::highlight::{self, CodeLine};

const OPTIONS: Options = Options::ENABLE_TABLES
    .union(Options::ENABLE_STRIKETHROUGH)
    .union(Options::ENABLE_TASKLISTS);

#[derive(Debug, Clone, PartialEq, Eq, Hash, uniffi::Enum)]
pub enum MarkdownBlock {
    Paragraph {
        runs: Vec<MarkdownRun>,
    },
    Heading {
        level: u8,
        runs: Vec<MarkdownRun>,
    },
    List {
        start: Option<u64>,
        items: Vec<MarkdownListItem>,
    },
    Quote {
        blocks: Vec<MarkdownBlock>,
    },
    Code {
        language: Option<String>,
        lines: Vec<CodeLine>,
    },
    Table {
        alignments: Vec<MarkdownAlignment>,
        header: Vec<MarkdownCell>,
        rows: Vec<MarkdownRow>,
    },
    Rule,
}

#[derive(Debug, Clone, PartialEq, Eq, Hash, uniffi::Record)]
pub struct MarkdownListItem {
    pub task: Option<MarkdownTask>,
    pub blocks: Vec<MarkdownBlock>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, uniffi::Enum)]
pub enum MarkdownTask {
    Open,
    Done,
}

#[derive(Debug, Clone, PartialEq, Eq, Hash, uniffi::Record)]
pub struct MarkdownRun {
    pub text: String,
    pub marks: Vec<MarkdownMark>,
    pub link: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, uniffi::Enum)]
pub enum MarkdownMark {
    Strong,
    Emphasis,
    Strikethrough,
    Code,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, uniffi::Enum)]
pub enum MarkdownAlignment {
    Leading,
    Center,
    Trailing,
}

#[derive(Debug, Clone, PartialEq, Eq, Hash, uniffi::Record)]
pub struct MarkdownCell {
    pub runs: Vec<MarkdownRun>,
}

#[derive(Debug, Clone, PartialEq, Eq, Hash, uniffi::Record)]
pub struct MarkdownRow {
    pub cells: Vec<MarkdownCell>,
}

#[derive(Debug, Clone, PartialEq, Eq, Hash, uniffi::Record)]
pub struct MarkdownUpdate {
    pub finished: Vec<MarkdownBlock>,
    pub tail: Option<MarkdownBlock>,
}

#[derive(Debug, Default, uniffi::Object)]
pub struct MarkdownStream {
    state: Mutex<StreamState>,
}

#[uniffi::export]
impl MarkdownStream {
    #[uniffi::constructor]
    pub fn new() -> Self {
        Self::default()
    }

    pub fn push(&self, text: &str) -> MarkdownUpdate {
        let mut state = self.state.lock().unwrap_or_else(PoisonError::into_inner);
        state.text.push_str(text);
        let settled = state.settled;
        let mut parsed = top_level(&state.text[settled..]);
        let tail = parsed.pop();
        if let Some((_, start)) = &tail {
            state.settled = settled + start;
        }
        MarkdownUpdate {
            finished: parsed.into_iter().map(|(block, _)| finish(block)).collect(),
            tail: tail.map(|(block, _)| block),
        }
    }

    pub fn finish(&self) -> Vec<MarkdownBlock> {
        let mut state = self.state.lock().unwrap_or_else(PoisonError::into_inner);
        let end = state.text.len();
        let settled = mem::replace(&mut state.settled, end);
        top_level(&state.text[settled..])
            .into_iter()
            .map(|(block, _)| finish(block))
            .collect()
    }
}

#[uniffi::export]
pub fn parse_markdown(text: &str) -> Vec<MarkdownBlock> {
    top_level(text)
        .into_iter()
        .map(|(block, _)| finish(block))
        .collect()
}

#[derive(Debug, Default)]
struct StreamState {
    text: String,
    settled: usize,
}

fn top_level(text: &str) -> Vec<(MarkdownBlock, usize)> {
    let mut builder = Builder::default();
    for (event, range) in Parser::new_ext(text, OPTIONS).into_offset_iter() {
        builder.event(event, range);
    }
    builder.top
}

fn finish(block: MarkdownBlock) -> MarkdownBlock {
    match block {
        MarkdownBlock::Code { language, lines } => {
            let highlighted = language
                .as_deref()
                .and_then(|language| highlight::highlight(language, &text_of(&lines)));
            MarkdownBlock::Code {
                lines: highlighted.unwrap_or(lines),
                language,
            }
        }
        MarkdownBlock::Quote { blocks } => MarkdownBlock::Quote {
            blocks: blocks.into_iter().map(finish).collect(),
        },
        MarkdownBlock::List { start, items } => MarkdownBlock::List {
            start,
            items: items
                .into_iter()
                .map(|item| MarkdownListItem {
                    task: item.task,
                    blocks: item.blocks.into_iter().map(finish).collect(),
                })
                .collect(),
        },
        other => other,
    }
}

fn text_of(lines: &[CodeLine]) -> String {
    lines
        .iter()
        .map(|line| {
            line.spans
                .iter()
                .map(|span| span.text.as_str())
                .collect::<String>()
        })
        .collect::<Vec<_>>()
        .join("\n")
}

#[derive(Debug, Default)]
struct Builder {
    top: Vec<(MarkdownBlock, usize)>,
    frames: Vec<Frame>,
    start: usize,
    strong: u32,
    emphasis: u32,
    strikethrough: u32,
    links: Vec<String>,
}

#[derive(Debug)]
enum Frame {
    Paragraph(Vec<MarkdownRun>),
    Heading(u8, Vec<MarkdownRun>),
    Quote(Vec<MarkdownBlock>),
    List(Option<u64>, Vec<MarkdownListItem>),
    Item(Option<MarkdownTask>, Vec<MarkdownBlock>, Vec<MarkdownRun>),
    Code(Option<String>, String),
    Html(String),
    Table(TableFrame),
}

#[derive(Debug, Default)]
struct TableFrame {
    alignments: Vec<MarkdownAlignment>,
    header: Vec<MarkdownCell>,
    rows: Vec<MarkdownRow>,
    cells: Vec<MarkdownCell>,
    runs: Vec<MarkdownRun>,
}

impl Builder {
    fn event(&mut self, event: Event<'_>, range: Range<usize>) {
        match event {
            Event::Start(tag) => self.open(tag, range.start),
            Event::End(tag) => self.close(tag),
            Event::Text(text) | Event::Html(text) | Event::InlineHtml(text) => self.text(&text),
            Event::Code(text) => self.inline(&text, Inline::Code),
            Event::SoftBreak => self.inline(" ", Inline::Prose),
            Event::HardBreak => self.inline("\n", Inline::Prose),
            Event::Rule => {
                self.mark_start(range.start);
                self.emit(MarkdownBlock::Rule);
            }
            Event::TaskListMarker(checked) => {
                if let Some(Frame::Item(task, _, _)) = self.frames.last_mut() {
                    *task = Some(if checked {
                        MarkdownTask::Done
                    } else {
                        MarkdownTask::Open
                    });
                }
            }
            _ => {}
        }
    }

    fn open(&mut self, tag: Tag<'_>, start: usize) {
        let frame = match tag {
            Tag::Paragraph => Frame::Paragraph(Vec::new()),
            Tag::Heading { level, .. } => Frame::Heading(heading_level(level), Vec::new()),
            Tag::BlockQuote(_) => Frame::Quote(Vec::new()),
            Tag::CodeBlock(kind) => Frame::Code(language_of(&kind), String::new()),
            Tag::HtmlBlock => Frame::Html(String::new()),
            Tag::List(first) => Frame::List(first, Vec::new()),
            Tag::Item => Frame::Item(None, Vec::new(), Vec::new()),
            Tag::Table(alignments) => Frame::Table(TableFrame {
                alignments: alignments.into_iter().map(alignment).collect(),
                ..TableFrame::default()
            }),
            Tag::Emphasis => {
                self.emphasis += 1;
                return;
            }
            Tag::Strong => {
                self.strong += 1;
                return;
            }
            Tag::Strikethrough => {
                self.strikethrough += 1;
                return;
            }
            Tag::Link { dest_url, .. } | Tag::Image { dest_url, .. } => {
                self.links.push(dest_url.into_string());
                return;
            }
            _ => return,
        };
        self.mark_start(start);
        self.settle_item_runs();
        self.frames.push(frame);
    }

    fn close(&mut self, tag: TagEnd) {
        match tag {
            TagEnd::Emphasis => self.emphasis = self.emphasis.saturating_sub(1),
            TagEnd::Strong => self.strong = self.strong.saturating_sub(1),
            TagEnd::Strikethrough => self.strikethrough = self.strikethrough.saturating_sub(1),
            TagEnd::Link | TagEnd::Image => {
                self.links.pop();
            }
            TagEnd::TableHead => self.end_table_head(),
            TagEnd::TableRow => self.end_table_row(),
            TagEnd::TableCell => self.end_table_cell(),
            TagEnd::Paragraph
            | TagEnd::Heading(_)
            | TagEnd::BlockQuote(_)
            | TagEnd::CodeBlock
            | TagEnd::HtmlBlock
            | TagEnd::List(_)
            | TagEnd::Item
            | TagEnd::Table => self.end_block(),
            _ => {}
        }
    }

    fn end_block(&mut self) {
        let Some(frame) = self.frames.pop() else {
            return;
        };
        let block = match frame {
            Frame::Paragraph(runs) => MarkdownBlock::Paragraph { runs },
            Frame::Heading(level, runs) => MarkdownBlock::Heading { level, runs },
            Frame::Quote(blocks) => MarkdownBlock::Quote { blocks },
            Frame::List(start, items) => MarkdownBlock::List { start, items },
            Frame::Code(language, text) => MarkdownBlock::Code {
                language,
                lines: highlight::plain(text.strip_suffix('\n').unwrap_or(&text)),
            },
            Frame::Html(text) => MarkdownBlock::Paragraph {
                runs: vec![MarkdownRun {
                    text: text.trim_end().to_owned(),
                    marks: Vec::new(),
                    link: None,
                }],
            },
            Frame::Table(table) => MarkdownBlock::Table {
                alignments: table.alignments,
                header: table.header,
                rows: table.rows,
            },
            Frame::Item(task, mut blocks, runs) => {
                if !runs.is_empty() {
                    blocks.push(MarkdownBlock::Paragraph { runs });
                }
                if let Some(Frame::List(_, items)) = self.frames.last_mut() {
                    items.push(MarkdownListItem { task, blocks });
                }
                return;
            }
        };
        self.emit(block);
    }

    fn emit(&mut self, block: MarkdownBlock) {
        self.settle_item_runs();
        match self.frames.last_mut() {
            None => self.top.push((block, self.start)),
            Some(Frame::Quote(blocks) | Frame::Item(_, blocks, _)) => blocks.push(block),
            Some(_) => {}
        }
    }

    fn mark_start(&mut self, start: usize) {
        if self.frames.is_empty() {
            self.start = start;
        }
    }

    fn settle_item_runs(&mut self) {
        if let Some(Frame::Item(_, blocks, runs)) = self.frames.last_mut()
            && !runs.is_empty()
        {
            blocks.push(MarkdownBlock::Paragraph {
                runs: mem::take(runs),
            });
        }
    }

    fn end_table_head(&mut self) {
        if let Some(Frame::Table(table)) = self.frames.last_mut() {
            table.header = mem::take(&mut table.cells);
        }
    }

    fn end_table_row(&mut self) {
        if let Some(Frame::Table(table)) = self.frames.last_mut() {
            let cells = mem::take(&mut table.cells);
            table.rows.push(MarkdownRow { cells });
        }
    }

    fn end_table_cell(&mut self) {
        if let Some(Frame::Table(table)) = self.frames.last_mut() {
            let runs = mem::take(&mut table.runs);
            table.cells.push(MarkdownCell { runs });
        }
    }

    fn text(&mut self, text: &str) {
        match self.frames.last_mut() {
            Some(Frame::Code(_, code) | Frame::Html(code)) => code.push_str(text),
            _ => self.inline(text, Inline::Prose),
        }
    }

    fn inline(&mut self, text: &str, inline: Inline) {
        let marks = self.marks(inline);
        let link = self.links.last().cloned();
        let runs = match self.frames.last_mut() {
            Some(Frame::Paragraph(runs) | Frame::Heading(_, runs) | Frame::Item(_, _, runs)) => {
                runs
            }
            Some(Frame::Table(table)) => &mut table.runs,
            _ => return,
        };
        match runs.last_mut() {
            Some(last) if last.marks == marks && last.link == link => last.text.push_str(text),
            _ => runs.push(MarkdownRun {
                text: text.to_owned(),
                marks,
                link,
            }),
        }
    }

    fn marks(&self, inline: Inline) -> Vec<MarkdownMark> {
        let active = [
            (self.strong > 0, MarkdownMark::Strong),
            (self.emphasis > 0, MarkdownMark::Emphasis),
            (self.strikethrough > 0, MarkdownMark::Strikethrough),
            (matches!(inline, Inline::Code), MarkdownMark::Code),
        ];
        active
            .into_iter()
            .filter_map(|(is_active, mark)| is_active.then_some(mark))
            .collect()
    }
}

#[derive(Debug, Clone, Copy)]
enum Inline {
    Prose,
    Code,
}

fn heading_level(level: HeadingLevel) -> u8 {
    match level {
        HeadingLevel::H1 => 1,
        HeadingLevel::H2 => 2,
        HeadingLevel::H3 => 3,
        HeadingLevel::H4 => 4,
        HeadingLevel::H5 => 5,
        HeadingLevel::H6 => 6,
    }
}

fn language_of(kind: &CodeBlockKind<'_>) -> Option<String> {
    match kind {
        CodeBlockKind::Fenced(info) => info.split_whitespace().next().map(str::to_owned),
        CodeBlockKind::Indented => None,
    }
}

fn alignment(alignment: pulldown_cmark::Alignment) -> MarkdownAlignment {
    match alignment {
        pulldown_cmark::Alignment::Center => MarkdownAlignment::Center,
        pulldown_cmark::Alignment::Right => MarkdownAlignment::Trailing,
        pulldown_cmark::Alignment::None | pulldown_cmark::Alignment::Left => {
            MarkdownAlignment::Leading
        }
    }
}
