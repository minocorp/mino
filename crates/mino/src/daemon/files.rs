use std::cmp::Reverse;
use std::collections::BTreeSet;
use std::path::{Path, PathBuf};

use anyhow::{Context, Result};

use mino_proto::FileMatch;

use crate::daemon::git;

const MATCHES_MAX: usize = 30;
const PLAIN_FILES_MAX: usize = 20_000;
const SKIPPED_FOLDERS: [&str; 3] = ["node_modules", "target", "dist"];

pub async fn search(folder: PathBuf, query: &str) -> Result<Vec<FileMatch>> {
    let files = match git::files(&folder).await {
        Ok(files) => files,
        Err(_) => tokio::task::spawn_blocking(move || walk(&folder))
            .await
            .context("failed to list files")?,
    };
    Ok(rank(&files, query))
}

fn walk(root: &Path) -> Vec<String> {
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
        if files.len() >= PLAIN_FILES_MAX {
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
}
