use std::cmp::Reverse;
use std::collections::BTreeSet;
use std::fs::File;
use std::io::{self, Read};
use std::path::{Path, PathBuf};

use anyhow::{Context, Result, bail};
use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use imagesize::ImageType;

use mino_proto::{FileContent, FileList, FileMatch, UnavailableReason};

use crate::daemon::git;

const MATCHES_MAX: usize = 30;
const LISTED_MAX: usize = 50_000;
const PLAIN_FILES_MAX: usize = 20_000;
const TEXT_MAX_BYTES: u64 = 1024 * 1024;
const IMAGE_MAX_BYTES: u64 = 5 * 1024 * 1024;
const SKIPPED_FOLDERS: [&str; 3] = ["node_modules", "target", "dist"];

pub async fn search(folder: PathBuf, query: &str) -> Result<Vec<FileMatch>> {
    let files = files_in(folder, PLAIN_FILES_MAX).await?;
    Ok(rank(&files, query))
}

pub async fn list(folder: PathBuf) -> Result<FileList> {
    let label = folder.display().to_string();
    let mut paths = files_in(folder, LISTED_MAX).await?;
    paths.retain(|path| !path.ends_with('/'));
    let is_truncated = paths.len() > LISTED_MAX;
    paths.truncate(LISTED_MAX);
    Ok(FileList {
        folder: label,
        paths,
        is_truncated,
    })
}

pub async fn read(folder: PathBuf, path: String) -> Result<FileContent> {
    tokio::task::spawn_blocking(move || content_of(&folder, &path))
        .await
        .context("failed to read the file")?
}

#[derive(Debug)]
pub struct Picture {
    pub media_type: &'static str,
    pub width: u32,
    pub height: u32,
    pub bytes: Vec<u8>,
}

pub async fn read_picture(path: PathBuf) -> Result<Picture> {
    tokio::task::spawn_blocking(move || {
        picture_at(&path).with_context(|| format!("cannot show {}", path.display()))
    })
    .await
    .context("failed to read the image")?
}

async fn files_in(folder: PathBuf, plain_max: usize) -> Result<Vec<String>> {
    match git::files(&folder).await {
        Ok(files) => Ok(files),
        Err(_) => tokio::task::spawn_blocking(move || walk(&folder, plain_max))
            .await
            .context("failed to list files"),
    }
}

fn content_of(folder: &Path, path: &str) -> Result<FileContent> {
    let Some((folder, file)) = resolved(folder)?.zip(resolved(&folder.join(path))?) else {
        return Ok(unavailable(UnavailableReason::Missing));
    };
    if !file.starts_with(&folder) {
        return Ok(unavailable(UnavailableReason::Outside));
    }
    let failed = || format!("failed to read {path}");
    let metadata = file.metadata().with_context(failed)?;
    if metadata.is_dir() {
        return Ok(unavailable(UnavailableReason::Folder));
    }
    if !metadata.is_file() {
        return Ok(unavailable(UnavailableReason::Binary));
    }
    let image_type = image_type(&file);
    let max_bytes = image_type.map_or(TEXT_MAX_BYTES, |_| IMAGE_MAX_BYTES);
    let Some(bytes) = read_up_to(&file, max_bytes).with_context(failed)? else {
        return Ok(unavailable(UnavailableReason::TooLarge));
    };
    Ok(match image_type {
        Some(media_type) => FileContent::Image {
            media_type: media_type.to_owned(),
            base64: STANDARD.encode(bytes),
        },
        None => text_of(bytes),
    })
}

fn picture_at(path: &Path) -> Result<Picture> {
    if !std::fs::metadata(path)?.is_file() {
        bail!("it is not a file");
    }
    let bytes = read_up_to(path, IMAGE_MAX_BYTES)?.context("it is larger than 5 MB")?;
    let media_type = match imagesize::image_type(&bytes) {
        Ok(ImageType::Png) => "image/png",
        Ok(ImageType::Jpeg) => "image/jpeg",
        Ok(ImageType::Gif) => "image/gif",
        Ok(ImageType::Webp) => "image/webp",
        Ok(_) | Err(_) => bail!("it is not a PNG, JPEG, GIF, or WebP image"),
    };
    let size = imagesize::blob_size(&bytes).context("its size cannot be read")?;
    Ok(Picture {
        media_type,
        width: u32::try_from(size.width)?,
        height: u32::try_from(size.height)?,
        bytes,
    })
}

fn resolved(path: &Path) -> Result<Option<PathBuf>> {
    match dunce::canonicalize(path) {
        Ok(path) => Ok(Some(path)),
        Err(err)
            if matches!(
                err.kind(),
                io::ErrorKind::NotFound | io::ErrorKind::NotADirectory
            ) =>
        {
            Ok(None)
        }
        Err(err) => Err(err).with_context(|| format!("failed to open {}", path.display())),
    }
}

fn unavailable(reason: UnavailableReason) -> FileContent {
    FileContent::Unavailable { reason }
}

fn image_type(path: &Path) -> Option<&'static str> {
    let extension = path.extension()?.to_str()?.to_lowercase();
    match extension.as_str() {
        "png" => Some("image/png"),
        "jpg" | "jpeg" => Some("image/jpeg"),
        "gif" => Some("image/gif"),
        "webp" => Some("image/webp"),
        _ => None,
    }
}

fn read_up_to(path: &Path, max_bytes: u64) -> io::Result<Option<Vec<u8>>> {
    let mut bytes = Vec::new();
    let length = File::open(path)?
        .take(max_bytes + 1)
        .read_to_end(&mut bytes)?;
    Ok((length as u64 <= max_bytes).then_some(bytes))
}

fn text_of(bytes: Vec<u8>) -> FileContent {
    match String::from_utf8(bytes) {
        Ok(text) if !text.contains('\0') => FileContent::Text { text },
        _ => unavailable(UnavailableReason::Binary),
    }
}

fn walk(root: &Path, max: usize) -> Vec<String> {
    let mut files = Vec::new();
    let mut folders = vec![root.to_path_buf()];
    while let Some(folder) = folders.pop() {
        let Ok(entries) = std::fs::read_dir(&folder) else {
            continue;
        };
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().into_owned();
            if name.starts_with('.') || SKIPPED_FOLDERS.contains(&name.as_str()) {
                continue;
            }
            match entry.file_type() {
                Ok(kind) if kind.is_dir() => folders.push(entry.path()),
                Ok(kind) if kind.is_file() => files.extend(relative_path(root, &entry.path())),
                Ok(_) | Err(_) => {}
            }
        }
        if files.len() > max {
            break;
        }
    }
    files
}

fn relative_path(root: &Path, path: &Path) -> Option<String> {
    let parts: Vec<&str> = path
        .strip_prefix(root)
        .ok()?
        .iter()
        .map(|part| part.to_str())
        .collect::<Option<_>>()?;
    Some(parts.join("/"))
}

fn rank(files: &[String], query: &str) -> Vec<FileMatch> {
    let query = query.to_lowercase();
    let folders: BTreeSet<&str> = files.iter().flat_map(|path| ancestors(path)).collect();
    let mut matches: Vec<(_, FileMatch)> = files
        .iter()
        .map(|path| (path.as_str(), false))
        .chain(folders.into_iter().map(|path| (path, true)))
        .filter_map(|(path, is_folder)| {
            let score = score(path, &query)?;
            let path = path.to_owned();
            Some((score, FileMatch { path, is_folder }))
        })
        .collect();
    matches.sort_by(|(left_score, left), (right_score, right)| {
        (Reverse(left_score), left.path.len(), &left.path).cmp(&(
            Reverse(right_score),
            right.path.len(),
            &right.path,
        ))
    });
    matches.truncate(MATCHES_MAX);
    matches.into_iter().map(|(_, found)| found).collect()
}

fn ancestors(path: &str) -> impl Iterator<Item = &str> {
    path.match_indices('/').map(|(end, _)| &path[..end])
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum Score {
    InPath,
    InName,
    NameStart,
}

fn score(path: &str, query: &str) -> Option<Score> {
    let path = path.to_lowercase();
    let name = path.rsplit('/').next().unwrap_or(&path);
    if name.starts_with(query) {
        Some(Score::NameStart)
    } else if name.contains(query) {
        Some(Score::InName)
    } else if path.contains(query) {
        Some(Score::InPath)
    } else {
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::daemon::tests::scratch_dir;

    fn paths(files: &[&str], query: &str) -> Vec<String> {
        let files: Vec<String> = files.iter().map(|path| (*path).to_owned()).collect();
        rank(&files, query)
            .into_iter()
            .map(|found| found.path)
            .collect()
    }

    #[test]
    fn names_that_start_with_the_query_come_first() {
        let files = ["src/cart/total.ts", "src/subtotal.ts", "total/readme.md"];
        assert_eq!(
            paths(&files, "Total"),
            [
                "total",
                "src/cart/total.ts",
                "src/subtotal.ts",
                "total/readme.md"
            ]
        );
    }

    #[test]
    fn folders_are_marked() {
        let found = rank(&["src/cart/total.ts".to_owned()], "cart");
        assert_eq!(found[0].path, "src/cart");
        assert!(found[0].is_folder);
        assert!(!found[1].is_folder);
    }

    #[tokio::test]
    async fn plain_folders_are_searched_without_hidden_files() {
        let root = scratch_dir();
        std::fs::create_dir_all(root.join("docs/.cache")).unwrap();
        std::fs::write(root.join("docs/plan.md"), "").unwrap();
        std::fs::write(root.join("docs/.cache/plan.md"), "").unwrap();
        let found = search(root, "plan").await.unwrap();
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].path, "docs/plan.md");
    }

    async fn reason_for(folder: &Path, path: &str) -> Option<UnavailableReason> {
        match read(folder.to_owned(), path.to_owned()).await.unwrap() {
            FileContent::Unavailable { reason } => Some(reason),
            FileContent::Text { .. } | FileContent::Image { .. } => None,
        }
    }

    #[tokio::test]
    async fn listed_files_come_with_their_folder() {
        let folder = scratch_dir();
        std::fs::create_dir_all(folder.join("docs")).unwrap();
        std::fs::write(folder.join("docs/plan.md"), "").unwrap();
        let list = list(folder.clone()).await.unwrap();
        assert_eq!(list.folder, folder.display().to_string());
        assert_eq!(list.paths, ["docs/plan.md"]);
        assert!(!list.is_truncated);
    }

    #[tokio::test]
    async fn text_and_images_are_read() {
        let folder = scratch_dir();
        std::fs::write(folder.join("메모.md"), "안녕").unwrap();
        std::fs::write(folder.join("shot.PNG"), "pixels").unwrap();
        let text = read(folder.clone(), "메모.md".into()).await.unwrap();
        assert_eq!(
            text,
            FileContent::Text {
                text: "안녕".into()
            }
        );
        let image = read(folder, "shot.PNG".into()).await.unwrap();
        assert_eq!(
            image,
            FileContent::Image {
                media_type: "image/png".into(),
                base64: STANDARD.encode("pixels"),
            }
        );
    }

    #[tokio::test]
    async fn files_that_cannot_be_shown_say_why() {
        let folder = scratch_dir();
        std::fs::create_dir_all(folder.join("src")).unwrap();
        std::fs::write(folder.join("zeros.bin"), b"a\0b").unwrap();
        std::fs::write(folder.join("euc-kr.txt"), b"\xb0\xa1").unwrap();
        assert_eq!(
            reason_for(&folder, "gone.ts").await,
            Some(UnavailableReason::Missing)
        );
        assert_eq!(
            reason_for(&folder, "src").await,
            Some(UnavailableReason::Folder)
        );
        assert_eq!(
            reason_for(&folder, "zeros.bin").await,
            Some(UnavailableReason::Binary)
        );
        assert_eq!(
            reason_for(&folder, "euc-kr.txt").await,
            Some(UnavailableReason::Binary)
        );
        assert_eq!(
            reason_for(&folder.join("gone"), "a.ts").await,
            Some(UnavailableReason::Missing)
        );
    }

    #[tokio::test]
    async fn text_is_read_up_to_its_limit() {
        let folder = scratch_dir();
        let largest = usize::try_from(TEXT_MAX_BYTES).unwrap();
        std::fs::write(folder.join("largest.txt"), "a".repeat(largest)).unwrap();
        std::fs::write(folder.join("larger.txt"), "a".repeat(largest + 1)).unwrap();
        assert_eq!(reason_for(&folder, "largest.txt").await, None);
        assert_eq!(
            reason_for(&folder, "larger.txt").await,
            Some(UnavailableReason::TooLarge)
        );
    }

    #[tokio::test]
    async fn only_files_inside_the_folder_are_read() {
        let root = scratch_dir();
        let folder = root.join("shop");
        std::fs::create_dir_all(&folder).unwrap();
        std::fs::write(root.join("secret.txt"), "secret").unwrap();
        std::fs::write(folder.join("cart.txt"), "cart").unwrap();
        let secret = root.join("secret.txt").display().to_string();
        let cart = folder.join("cart.txt").display().to_string();
        assert_eq!(
            reason_for(&folder, "../secret.txt").await,
            Some(UnavailableReason::Outside)
        );
        assert_eq!(
            reason_for(&folder, &secret).await,
            Some(UnavailableReason::Outside)
        );
        assert_eq!(reason_for(&folder, &cart).await, None);
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn links_are_followed_only_inside_the_folder() {
        use std::os::unix::fs::symlink;

        let root = scratch_dir();
        let folder = root.join("shop");
        std::fs::create_dir_all(&folder).unwrap();
        std::fs::write(root.join("secret.txt"), "secret").unwrap();
        std::fs::write(folder.join("cart.txt"), "cart").unwrap();
        symlink(root.join("secret.txt"), folder.join("leak.txt")).unwrap();
        symlink("cart.txt", folder.join("alias.txt")).unwrap();
        symlink(&folder, root.join("linked")).unwrap();
        assert_eq!(
            reason_for(&folder, "leak.txt").await,
            Some(UnavailableReason::Outside)
        );
        assert_eq!(reason_for(&folder, "alias.txt").await, None);
        assert_eq!(reason_for(&root.join("linked"), "cart.txt").await, None);
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn sockets_are_not_opened() {
        let folder = scratch_dir();
        let _listener = std::os::unix::net::UnixListener::bind(folder.join("s")).unwrap();
        assert_eq!(
            reason_for(&folder, "s").await,
            Some(UnavailableReason::Binary)
        );
    }
}
