use std::io;
use std::path::{Path, PathBuf};

use anyhow::{Context, Result};
use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use uuid::Uuid;

use mino_proto::{Attachment, UploadsAddParams};

use crate::daemon::agent::{AttachedFile, Image};

const IMAGE_TYPES: [&str; 4] = ["image/png", "image/jpeg", "image/gif", "image/webp"];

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
        let dir = self.root.join(&id);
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
        match tokio::fs::remove_dir_all(self.folder(id)?).await {
            Err(err) if err.kind() != io::ErrorKind::NotFound => {
                Err(err).context("failed to remove the file")
            }
            _ => Ok(()),
        }
    }

    fn folder(&self, id: &str) -> Result<PathBuf> {
        let id = Uuid::parse_str(id).context("unknown file")?;
        Ok(self.root.join(id.to_string()))
    }

    async fn path(&self, id: &str) -> Result<PathBuf> {
        let mut files = tokio::fs::read_dir(self.folder(id)?)
            .await
            .context("unknown file")?;
        let file = files.next_entry().await.context("unknown file")?;
        Ok(file.context("unknown file")?.path())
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
    async fn ids_cannot_leave_the_upload_folder() {
        let uploads = Uploads::new(scratch_dir());
        assert!(uploads.read("../..").await.is_err());
    }
}
