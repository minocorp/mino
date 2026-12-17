use std::io;
use std::path::Path;

use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Settings {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tailscale: Option<Serving>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Serving {
    pub owners: Vec<String>,
}

pub async fn load(path: &Path) -> Result<Settings> {
    let bytes = match tokio::fs::read(path).await {
        Ok(bytes) => bytes,
        Err(err) if err.kind() == io::ErrorKind::NotFound => return Ok(Settings::default()),
        Err(err) => return Err(err).context("failed to read settings"),
    };
    serde_json::from_slice(&bytes).context("invalid settings file")
}

pub async fn save(path: &Path, settings: &Settings) -> Result<()> {
    let mut bytes = serde_json::to_vec_pretty(settings).expect("settings always serialize");
    bytes.push(b'\n');
    let staged = path.with_extension("json.tmp");
    tokio::fs::write(&staged, bytes)
        .await
        .context("failed to write settings")?;
    tokio::fs::rename(&staged, path)
        .await
        .context("failed to replace settings")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn scratch_file(name: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!("mino-settings-{}-{name}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        dir.join("settings.json")
    }

    #[tokio::test]
    async fn missing_file_means_defaults() {
        let path = scratch_file("missing");
        let _ = std::fs::remove_file(&path);
        assert_eq!(load(&path).await.unwrap(), Settings::default());
    }

    #[tokio::test]
    async fn saved_settings_load_back() {
        let path = scratch_file("round-trip");
        let settings = Settings {
            tailscale: Some(Serving {
                owners: vec!["me@example.com".into()],
            }),
        };
        save(&path, &settings).await.unwrap();
        assert_eq!(load(&path).await.unwrap(), settings);
        std::fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[tokio::test]
    async fn unknown_fields_are_ignored() {
        let path = scratch_file("unknown");
        std::fs::write(&path, r#"{"tailscale":{"owners":["a@b"]},"later":1}"#).unwrap();
        let settings = load(&path).await.unwrap();
        assert_eq!(settings.tailscale.unwrap().owners, ["a@b"]);
        std::fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }
}
