mod connection;
mod endpoint;
mod error;
mod frame;
mod launch;
mod paths;

pub use connection::{Connection, Notifications};
pub use endpoint::{Duplex, Endpoint, Stream};
pub use error::Error;
pub use frame::{Frame, read_frame, write_lines};
pub use launch::{
    DAEMON_NAME, daemon_executable, open_or_spawn, spawn_daemon, wait_until_reachable,
    wait_until_stopped,
};
pub use paths::{HOME_OVERRIDE_VAR, Paths};

pub const VERSION: &str = env!("CARGO_PKG_VERSION");
