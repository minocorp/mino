use anyhow::{Result, bail};
use serde::{Deserialize, Serialize};

use mino_client::{HOME_OVERRIDE_VAR, Paths};
use mino_proto::{MachineSettings, SettingsChange};

use crate::autostart;
use crate::daemon::{Daemon, stored};

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Settings {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tailscale: Option<Serving>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub keep_awake: Option<bool>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Serving {
    pub owners: Vec<String>,
}

impl Settings {
    pub fn machine(&self, paths: &Paths) -> MachineSettings {
        MachineSettings {
            keep_awake: self.keep_awake.unwrap_or(true),
            start_at_login: !paths.is_isolated && autostart::is_enabled(),
        }
    }
}

pub async fn update(daemon: &Daemon, change: SettingsChange) -> Result<MachineSettings> {
    if let Some(is_wanted) = change.start_at_login {
        set_start_at_login(&daemon.paths, is_wanted).await?;
    }
    let mut settings = daemon.settings.lock().await;
    if let Some(keep_awake) = change.keep_awake {
        let mut next = settings.clone();
        next.keep_awake = Some(keep_awake);
        stored::save(&daemon.paths.settings_file(), &next).await?;
        *settings = next;
    }
    let machine = settings.machine(&daemon.paths);
    drop(settings);
    daemon.machine.send_replace(machine);
    Ok(machine)
}

async fn set_start_at_login(paths: &Paths, is_wanted: bool) -> Result<()> {
    if paths.is_isolated {
        bail!(
            "starting at login is only for the main copy of Mino, not one started with {HOME_OVERRIDE_VAR}"
        );
    }
    let change = if is_wanted {
        autostart::enable
    } else {
        autostart::disable
    };
    tokio::task::spawn_blocking(change).await?
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::daemon::tests::scratch_dir;

    #[test]
    fn unknown_fields_are_ignored() {
        let text = r#"{"tailscale":{"owners":["a@b"]},"later":1}"#;
        let settings: Settings = serde_json::from_str(text).unwrap();
        assert_eq!(settings.tailscale.unwrap().owners, ["a@b"]);
    }

    #[test]
    fn computers_stay_awake_for_agents_unless_told_otherwise() {
        let paths = Paths::at(scratch_dir());
        let settings: Settings = serde_json::from_str("{}").unwrap();
        assert!(settings.machine(&paths).keep_awake);
        let settings: Settings = serde_json::from_str(r#"{"keep_awake":false}"#).unwrap();
        assert!(!settings.machine(&paths).keep_awake);
    }
}
