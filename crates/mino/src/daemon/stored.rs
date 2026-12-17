use std::io;
use std::path::Path;

use anyhow::{Context, Result};
use serde::Serialize;
use serde::de::DeserializeOwned;

pub async fn load<T: DeserializeOwned + Default>(path: &Path) -> Result<T> {
    let bytes = match tokio::fs::read(path).await {
        Ok(bytes) => bytes,
        Err(err) if err.kind() == io::ErrorKind::NotFound => return Ok(T::default()),
        Err(err) => return Err(err).with_context(|| format!("failed to read {}", path.display())),
    };
    serde_json::from_slice(&bytes).with_context(|| format!("invalid file {}", path.display()))
}

pub async fn save<T: Serialize + Sync>(path: &Path, value: &T) -> Result<()> {
    let mut bytes = serde_json::to_vec_pretty(value).expect("stored values always serialize");
    bytes.push(b'\n');
    let staged = path.with_extension("tmp");
    tokio::fs::write(&staged, bytes)
        .await
        .with_context(|| format!("failed to write {}", staged.display()))?;
    tokio::fs::rename(&staged, path)
        .await
        .with_context(|| format!("failed to replace {}", path.display()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::daemon::tests::scratch_dir;

    #[tokio::test]
    async fn missing_files_load_as_defaults() {
        let path = scratch_dir().join("list.json");
        let loaded: Vec<String> = load(&path).await.unwrap();
        assert_eq!(loaded, Vec::<String>::new());
    }

    #[tokio::test]
    async fn saved_values_load_back() {
        let path = scratch_dir().join("list.json");
        save(&path, &["one", "two"]).await.unwrap();
        let loaded: Vec<String> = load(&path).await.unwrap();
        assert_eq!(loaded, ["one", "two"]);
    }

    #[tokio::test]
    async fn broken_files_are_errors() {
        let path = scratch_dir().join("list.json");
        std::fs::write(&path, "{").unwrap();
        assert!(load::<Vec<String>>(&path).await.is_err());
    }
}
