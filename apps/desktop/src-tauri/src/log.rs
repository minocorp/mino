use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

use tokio::io::AsyncWriteExt;

use mino_client::Paths;

const LOG_FILE: &str = "desktop.log";
const OLD_LOG_FILE: &str = "desktop.old.log";
const MAX_LOG_BYTES: u64 = 4 * 1024 * 1024;
const MAX_MESSAGE_BYTES: usize = 16 * 1024;

pub async fn append(paths: &Paths, message: &str) -> std::io::Result<()> {
    tokio::fs::create_dir_all(&paths.logs).await?;
    let file = paths.logs.join(LOG_FILE);
    rotate_if_full(&file, &paths.logs.join(OLD_LOG_FILE)).await?;
    let line = format!("{} {}\n", seconds_now(), clipped(message));
    let mut log = tokio::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(&file)
        .await?;
    log.write_all(line.as_bytes()).await
}

async fn rotate_if_full(file: &Path, old: &Path) -> std::io::Result<()> {
    match tokio::fs::metadata(file).await {
        Ok(metadata) if metadata.len() > MAX_LOG_BYTES => tokio::fs::rename(file, old).await,
        _ => Ok(()),
    }
}

fn clipped(message: &str) -> &str {
    if message.len() <= MAX_MESSAGE_BYTES {
        return message;
    }
    let mut end = MAX_MESSAGE_BYTES;
    while !message.is_char_boundary(end) {
        end -= 1;
    }
    &message[..end]
}

fn seconds_now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |since| since.as_secs())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn long_messages_are_clipped_on_a_character_boundary() {
        let message = "é".repeat(MAX_MESSAGE_BYTES);
        let clipped = clipped(&message);
        assert!(clipped.len() <= MAX_MESSAGE_BYTES);
        assert!(message.starts_with(clipped));
    }
}
