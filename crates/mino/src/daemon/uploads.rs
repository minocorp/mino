use std::io;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

use anyhow::{Context, Result, bail};
use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use uuid::Uuid;

use mino_proto::{Attachment, ShownImage, UploadsAddParams};

use crate::daemon::agent::{AttachedFile, Image, ImageFile, SHOWN_IMAGES_MAX};
use crate::daemon::files;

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
        let name = name_of(Path::new(&params.name))?;
        let bytes = STANDARD
            .decode(params.data)
            .context("the file is not valid base64")?;
        Ok(Attachment {
            id: self.save(&name, &bytes).await?,
            name,
            media_type: params.media_type,
        })
    }

    pub async fn show(&self, folder: &Path, files: Vec<ImageFile>) -> Result<Vec<ShownImage>> {
        if files.is_empty() || files.len() > SHOWN_IMAGES_MAX {
            bail!("show 1 to {SHOWN_IMAGES_MAX} images at a time");
        }
        let mut pictures = Vec::new();
        for file in files {
            let path = folder.join(&file.path);
            pictures.push((file, files::read_picture(path).await?));
        }
        let mut shown = Vec::new();
        for (file, picture) in pictures {
            shown.push(ShownImage {
                id: self.save(&name_of(&file.path)?, &picture.bytes).await?,
                media_type: picture.media_type.to_owned(),
                caption: file.caption,
                width: picture.width,
                height: picture.height,
            });
        }
        for image in &shown {
            self.keep(&image.id).await?;
        }
        Ok(shown)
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

    pub async fn release(&self, id: &str) -> Result<()> {
        let id = parsed(id)?;
        let kept = self.root.join(&id);
        let mut entries = match tokio::fs::read_dir(&kept).await {
            Ok(entries) => entries,
            Err(err) if err.kind() == io::ErrorKind::NotFound => return Ok(()),
            Err(err) => return Err(err).context("failed to release the file"),
        };
        let pending_root = self.root.join(PENDING);
        tokio::fs::create_dir_all(&pending_root)
            .await
            .context("failed to create the upload folder")?;
        let staged = pending_root.join(format!(".{}", Uuid::new_v4()));
        tokio::fs::create_dir_all(&staged)
            .await
            .context("failed to create the upload folder")?;
        while let Some(entry) = entries
            .next_entry()
            .await
            .context("failed to release the file")?
        {
            tokio::fs::rename(entry.path(), staged.join(entry.file_name()))
                .await
                .context("failed to release the file")?;
        }
        let pending = pending_root.join(&id);
        remove_folder(&pending).await?;
        tokio::fs::rename(&staged, &pending)
            .await
            .context("failed to release the file")?;
        remove_folder(&kept).await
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

    async fn save(&self, name: &str, bytes: &[u8]) -> Result<String> {
        let id = Uuid::new_v4().to_string();
        let dir = self.root.join(PENDING).join(&id);
        tokio::fs::create_dir_all(&dir)
            .await
            .context("failed to create the upload folder")?;
        tokio::fs::write(dir.join(name), bytes)
            .await
            .context("failed to save the file")?;
        Ok(id)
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

fn name_of(path: &Path) -> Result<String> {
    let name = path.file_name().and_then(|name| name.to_str());
    Ok(name.context("the file has no name")?.to_owned())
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
pub mod tests {
    use super::*;
    use crate::daemon::tests::scratch_dir;

    pub const PNG: &[u8] = b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR\0\0\0\x03\0\0\0\x02\x08\x02\0\0\0";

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

    fn image_file(path: &str) -> ImageFile {
        ImageFile {
            path: path.into(),
            caption: "Home".into(),
        }
    }

    #[tokio::test]
    async fn shown_images_outlive_the_file_and_a_sweep() {
        let folder = scratch_dir();
        std::fs::write(folder.join("home.png"), PNG).unwrap();
        let uploads = Uploads::new(folder.join("uploads"));
        let files = vec![image_file("home.png")];
        let shown = uploads.show(&folder, files).await.unwrap();
        assert_eq!((shown[0].width, shown[0].height), (3, 2));
        assert_eq!(shown[0].media_type, "image/png");

        std::fs::remove_file(folder.join("home.png")).unwrap();
        let later = SystemTime::now() + std::time::Duration::from_secs(1);
        uploads.sweep(later).await;
        assert_eq!(
            uploads.read(&shown[0].id).await.unwrap(),
            STANDARD.encode(PNG)
        );
    }

    #[tokio::test]
    async fn images_that_cannot_be_shown_say_why() {
        let folder = scratch_dir();
        std::fs::write(folder.join("home.png"), PNG).unwrap();
        std::fs::write(folder.join("notes.png"), "hello").unwrap();
        std::fs::write(folder.join("huge.png"), vec![0; 6 * 1024 * 1024]).unwrap();
        let uploads = Uploads::new(folder.join("uploads"));
        for (name, reason) in [
            ("missing.png", "cannot show"),
            ("notes.png", "not a PNG"),
            ("huge.png", "larger than 5 MB"),
            ("uploads", "cannot show"),
        ] {
            let files = vec![image_file("home.png"), image_file(name)];
            let err = uploads.show(&folder, files).await.unwrap_err();
            assert!(format!("{err:#}").contains(reason), "{err:#}");
        }
        let many = vec![image_file("home.png"); 5];
        assert!(uploads.show(&folder, many).await.is_err());
        assert!(uploads.show(&folder, Vec::new()).await.is_err());
        assert!(!uploads.root.exists());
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

    #[tokio::test]
    async fn releasing_moves_a_kept_upload_back_to_pending_for_future_sweeps() {
        let uploads = Uploads::new(scratch_dir());
        let file = uploads
            .add(upload("draft.txt", "text/plain"))
            .await
            .unwrap();
        uploads.attach(&file).await.unwrap();
        assert!(uploads.root.join(&file.id).exists());

        uploads.release(&file.id).await.unwrap();
        assert!(!uploads.root.join(&file.id).exists());
        assert!(uploads.root.join(PENDING).join(&file.id).exists());
        assert!(uploads.read(&file.id).await.is_ok());

        uploads.release(&file.id).await.unwrap();
        uploads.release(&Uuid::new_v4().to_string()).await.unwrap();

        let earlier = SystemTime::now() - std::time::Duration::from_hours(1);
        uploads.sweep(earlier).await;
        assert!(uploads.read(&file.id).await.is_ok());

        let later = SystemTime::now() + std::time::Duration::from_secs(1);
        uploads.sweep(later).await;
        assert!(uploads.read(&file.id).await.is_err());
    }
}
