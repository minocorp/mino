mod connection;
mod endpoint;
mod error;
mod frame;
mod hosts;
mod inbox;
mod launch;
mod link;
mod outline;
mod paths;
mod transcript;

pub use connection::{Connection, Notifications};
pub use endpoint::{Duplex, Endpoint, Stream};
pub use error::Error;
pub use frame::{Frame, read_frame, write_lines};
pub use hosts::{Hosts, HostsConfig, KnownHost, LOCAL_HOST};
pub use inbox::{Attention, InboxItem, InboxSection, archived, attention_of, inbox, is_offline};
pub use launch::{
    DAEMON_NAME, daemon_executable, open_or_spawn, spawn_daemon, wait_until_reachable,
    wait_until_stopped,
};
pub use link::{FeedItem, Link, LinkState, Subscription};
pub use outline::{
    Asked, Ending, Message, OpenQuestion, Outline, OutlineChange, Row, StepGroup, StepRow,
    StepSummary, TurnOutline, WorkBlock, WorkLabel, summary_of,
};
pub use paths::{HOME_OVERRIDE_VAR, Paths};
pub use transcript::{Changed, Transcript};

pub const VERSION: &str = match option_env!("MINO_VERSION") {
    Some(released) => released,
    None => env!("CARGO_PKG_VERSION"),
};
