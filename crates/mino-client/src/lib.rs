mod connection;
mod endpoint;
mod error;
mod frame;
mod paths;

pub use connection::{Connection, Notifications};
pub use endpoint::{Duplex, Endpoint, Stream};
pub use error::Error;
pub use frame::{Frame, read_frame, write_lines};
pub use paths::{HOME_OVERRIDE_VAR, Paths};

pub const VERSION: &str = env!("CARGO_PKG_VERSION");
