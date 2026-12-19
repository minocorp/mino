mod diff;
mod engine;
mod error;
mod highlight;
mod markdown;
mod records;
mod session;

pub use diff::{DiffFile, DiffHunk, DiffKind, DiffLine, DiffSpan};
pub use engine::{Core, CoreConfig, HomeListener, Watch};
pub use error::CoreError;
pub use highlight::{CodeLine, CodeSpan, SyntaxRole};
pub use markdown::{
    MarkdownAlignment, MarkdownBlock, MarkdownCell, MarkdownListItem, MarkdownMark, MarkdownRow,
    MarkdownRun, MarkdownStream, MarkdownTask, MarkdownUpdate, parse_markdown,
};
pub use records::{Computer, Home, StartRequest, TranscriptUpdate};
pub use session::{SessionLink, SessionListener};

uniffi::setup_scaffolding!();
