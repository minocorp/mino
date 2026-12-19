mod diff;
mod engine;
mod error;
mod highlight;
mod machine;
mod markdown;
mod records;
mod session;
mod terminal;

pub use diff::{DiffFile, DiffHunk, DiffKind, DiffLine, DiffSpan};
pub use engine::{Core, CoreConfig, HomeListener, LocalDaemon, Watch, core_version};
pub use error::CoreError;
pub use highlight::{CodeLine, CodeSpan, SyntaxRole};
pub use machine::{Daemon, Machine, MachineListener, Tailnet};
pub use markdown::{
    MarkdownAlignment, MarkdownBlock, MarkdownCell, MarkdownListItem, MarkdownMark, MarkdownRow,
    MarkdownRun, MarkdownStream, MarkdownTask, MarkdownUpdate, parse_markdown,
};
pub use records::{Computer, Home, StartRequest, TranscriptUpdate};
pub use session::{SessionLink, SessionListener};
pub use terminal::{TerminalLink, TerminalListener};

uniffi::setup_scaffolding!();
