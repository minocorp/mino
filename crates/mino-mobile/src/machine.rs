use std::sync::Arc;

use serde::de::DeserializeOwned;
use serde_json::Value;

use mino_client::{FeedItem, Link, LinkState};
use mino_proto::{MachineSettings, Status, TailscaleState, TailscaleStatus, Topic};

#[derive(Debug, Clone, Default, PartialEq, Eq, uniffi::Record)]
pub struct Machine {
    pub daemon: Option<Daemon>,
    pub settings: Option<MachineSettings>,
}

#[derive(Debug, Clone, PartialEq, Eq, uniffi::Record)]
pub struct Daemon {
    pub version: String,
    pub pid: u32,
    pub started_at_secs: u64,
    pub clients: u64,
    pub is_isolated: bool,
    pub tailnet: Tailnet,
}

#[derive(Debug, Clone, PartialEq, Eq, uniffi::Record)]
pub struct Tailnet {
    pub state: TailscaleState,
    pub owners: Vec<String>,
    pub addresses: Vec<String>,
    pub error: Option<String>,
}

#[uniffi::export(with_foreign)]
pub trait MachineListener: Send + Sync {
    fn on_machine(&self, machine: Machine);
}

impl From<Status> for Daemon {
    fn from(status: Status) -> Self {
        Self {
            version: status.version,
            pid: status.pid,
            started_at_secs: status.started_at_secs,
            clients: u64::try_from(status.clients).unwrap_or(u64::MAX),
            is_isolated: status.is_isolated,
            tailnet: status.tailscale.into(),
        }
    }
}

impl From<TailscaleStatus> for Tailnet {
    fn from(status: TailscaleStatus) -> Self {
        Self {
            state: status.state,
            owners: status.owners,
            addresses: status.addresses.iter().map(ToString::to_string).collect(),
            error: status.error,
        }
    }
}

pub(crate) async fn follow_machine(link: Arc<Link>, listener: Arc<dyn MachineListener>) {
    let mut daemon = link.subscribe(Topic::Daemon);
    let mut settings = link.subscribe(Topic::Settings);
    let mut state = link.state();
    let mut machine = Machine::default();
    listener.on_machine(machine.clone());
    loop {
        tokio::select! {
            item = daemon.recv() => {
                let Some(item) = item else { return };
                machine.daemon = parsed::<Status>(item).map(Daemon::from).or(machine.daemon);
            }
            item = settings.recv() => {
                let Some(item) = item else { return };
                machine.settings = parsed(item).or(machine.settings);
            }
            changed = state.changed() => {
                if changed.is_err() {
                    return;
                }
                if *state.borrow_and_update() == LinkState::Connected {
                    continue;
                }
                machine = Machine::default();
            }
        }
        listener.on_machine(machine.clone());
    }
}

fn parsed<T: DeserializeOwned>(item: FeedItem) -> Option<T> {
    item.ok()
        .and_then(|value: Value| serde_json::from_value(value).ok())
}
