use std::io;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

use anyhow::{Context, Result};
use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use uuid::Uuid;

use mino_proto::{Attachment, UploadsAddParams};

use crate::daemon::agent::{AttachedFile, Image};

const IMAGE_TYPES: [&str; 4] = ["image/png", "image/jpeg", "image/gif", "image/webp"];
const PENDING: &str = "pending";

#[derive(Debug)]
pub struct Uploads {
    root: PathBuf,
}

impl Uploads {
    pub fn new(root: PathBuf) -> Self {
        Self { root }
    }

    pub async fn add(&self, params: UploadsAddParams) -> Result<Attachment> {
        let name = Path::new(&params.name)
            .file_name()
            .and_then(|name| name.to_str())
            .context("the file has no name")?
            .to_owned();
        let bytes = STANDARD
            .decode(params.data)
            .context("the file is not valid base64")?;
        let id = Uuid::new_v4().to_string();
        let dir = self.root.join(PENDING).join(&id);
        tokio::fs::create_dir_all(&dir)
            .await
            .context("failed to create the upload folder")?;
        tokio::fs::write(dir.join(&name), bytes)
            .await
            .context("failed to save the file")?;
        Ok(Attachment {
            id,
            name,
            media_type: params.media_type,
        })
    }

    pub async fn read(&self, id: &str) -> Result<String> {
        let path = self.path(id).await?;
        encode(&path).await
    }

    pub async fn attach(&self, attachment: &Attachment) -> Result<AttachedFile> {
        self.keep(&attachment.id).await?;
        let path = self.path(&attachment.id).await?;
        let media_type = attachment.media_type.clone();
        let image = if IMAGE_TYPES.contains(&media_type.as_str()) {
            let base64 = encode(&path).await?;
            Some(Image { media_type, base64 })
        } else {
            None
        };
        Ok(AttachedFile { path, image })
    }

    pub async fn remove(&self, id: &str) -> Result<()> {
        let id = parsed(id)?;
        remove_folder(&self.root.join(&id)).await?;
        remove_folder(&self.root.join(PENDING).join(&id)).await
    }

    pub async fn sweep(&self, sent_before: SystemTime) {
        let Ok(mut entries) = tokio::fs::read_dir(self.root.join(PENDING)).await else {
            return;
        };
        while let Ok(Some(entry)) = entries.next_entry().await {
            let modified = entry
                .metadata()
                .await
                .and_then(|metadata| metadata.modified());
            if modified.is_ok_and(|modified| modified < sent_before) {
                let _ = remove_folder(&entry.path()).await;
            }
        }
    }

    async fn keep(&self, id: &str) -> Result<()> {
        let id = parsed(id)?;
        match tokio::fs::rename(self.root.join(PENDING).join(&id), self.root.join(&id)).await {
            Err(err) if err.kind() != io::ErrorKind::NotFound => {
                Err(err).context("failed to keep the file")
            }
            _ => Ok(()),
        }
    }

    async fn path(&self, id: &str) -> Result<PathBuf> {
        let id = parsed(id)?;
        let kept = self.root.join(&id);
        let folder = if tokio::fs::try_exists(&kept).await.unwrap_or(false) {
            kept
        } else {
            self.root.join(PENDING).join(&id)
        };
        let mut files = tokio::fs::read_dir(folder).await.context("unknown file")?;
        let file = files.next_entry().await.context("unknown file")?;
        Ok(file.context("unknown file")?.path())
    }
}

fn parsed(id: &str) -> Result<String> {
    Ok(Uuid::parse_str(id).context("unknown file")?.to_string())
}

async fn remove_folder(folder: &Path) -> Result<()> {
    match tokio::fs::remove_dir_all(folder).await {
        Err(err) if err.kind() != io::ErrorKind::NotFound => {
            Err(err).context("failed to remove the file")
        }
        _ => Ok(()),
    }
}

async fn encode(path: &Path) -> Result<String> {
    let bytes = tokio::fs::read(path)
        .await
        .with_context(|| format!("failed to read {}", path.display()))?;
    Ok(STANDARD.encode(bytes))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::daemon::tests::scratch_dir;

    fn upload(name: &str, media_type: &str) -> UploadsAddParams {
        UploadsAddParams {
            name: name.into(),
            media_type: media_type.into(),
            data: STANDARD.encode("hello"),
        }
    }

    #[tokio::test]
    async fn uploads_keep_only_the_file_name() {
        let uploads = Uploads::new(scratch_dir());
        let params = upload("../../notes.txt", "text/plain");
        let attachment = uploads.add(params).await.unwrap();
        assert_eq!(attachment.name, "notes.txt");
        let file = uploads.attach(&attachment).await.unwrap();
        assert!(file.path.starts_with(&uploads.root));
        assert!(file.image.is_none());
    }

    #[tokio::test]
    async fn images_are_attached_with_their_content() {
        let uploads = Uploads::new(scratch_dir());
        let params = upload("shot.png", "image/png");
        let attachment = uploads.add(params).await.unwrap();
        let file = uploads.attach(&attachment).await.unwrap();
        assert_eq!(file.image.unwrap().base64, STANDARD.encode("hello"));
    }

    #[tokio::test]
    async fn sweeping_removes_only_files_that_were_never_sent() {
        let uploads = Uploads::new(scratch_dir());
        let sent = uploads.add(upload("sent.txt", "text/plain")).await.unwrap();
        let unsent = uploads
            .add(upload("draft.txt", "text/plain"))
            .await
            .unwrap();
        uploads.attach(&sent).await.unwrap();

        let later = SystemTime::now() + std::time::Duration::from_secs(1);
        uploads.sweep(later).await;
        assert!(uploads.read(&sent.id).await.is_ok());
        assert!(uploads.read(&unsent.id).await.is_err());
    }

    #[tokio::test]
    async fn recent_unsent_files_survive_a_sweep() {
        let uploads = Uploads::new(scratch_dir());
        let unsent = uploads
            .add(upload("draft.txt", "text/plain"))
            .await
            .unwrap();
        let earlier = SystemTime::now() - std::time::Duration::from_hours(1);
        uploads.sweep(earlier).await;
        assert!(uploads.read(&unsent.id).await.is_ok());
    }

    #[tokio::test]
    async fn ids_cannot_leave_the_upload_folder() {
        let uploads = Uploads::new(scratch_dir());
        assert!(uploads.read("../..").await.is_err());
    }
}
