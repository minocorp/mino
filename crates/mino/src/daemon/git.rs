use std::collections::{BTreeSet, HashSet};
use std::ffi::OsStr;
use std::io;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::Duration;

use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};
use tokio::io::AsyncWriteExt;
use tokio::process::Command;
use uuid::Uuid;

use mino_proto::{FileChange, FileDiff};

use crate::daemon::shell;

const FETCH_TIMEOUT: Duration = Duration::from_secs(10);
const DIFF_MAX_BYTES: usize = 400_000;
const BRANCH_PREFIX: &str = "mino/";
const BRANCH_WORDS: usize = 4;
const REMOVED_PREFIX: &str = ".removed-";
const INCLUDE_FILE: &str = ".worktreeinclude";

pub async fn branch(folder: &Path) -> Option<String> {
    let named = git(folder, ["symbolic-ref", "--short", "--quiet", "HEAD"]).await;
    let branch = match named {
        Ok(branch) => branch,
        Err(_) => git(folder, ["rev-parse", "--short", "HEAD"]).await.ok()?,
    };
    Some(branch.trim().to_owned())
}

pub async fn branches(folder: &Path) -> Result<Vec<String>> {
    let output = git(
        folder,
        [
            "for-each-ref",
            "--sort=-committerdate",
            "--format=%(refname:short)",
            "refs/heads",
        ],
    )
    .await?;
    Ok(output.lines().map(str::to_owned).collect())
}

pub async fn switch(folder: &Path, branch: &str) -> Result<()> {
    git(folder, ["switch", "--quiet", branch]).await?;
    Ok(())
}

pub async fn files(folder: &Path) -> Result<Vec<String>> {
    let known = git(
        folder,
        [
            "ls-files",
            "--cached",
            "--others",
            "--exclude-standard",
            "-z",
        ],
    )
    .await?;
    let deleted = git(folder, ["ls-files", "--deleted", "-z"]).await?;
    let deleted: HashSet<&str> = split_nul(&deleted).collect();
    let present: BTreeSet<&str> = split_nul(&known)
        .filter(|path| !deleted.contains(path))
        .collect();
    Ok(present.into_iter().map(str::to_owned).collect())
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Worktree {
    pub folder: PathBuf,
    pub branch: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Head {
    pub commit: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub branch: Option<String>,
}

pub async fn add_worktree(
    folder: &Path,
    worktrees: &Path,
    title: &str,
    taken: &[PathBuf],
) -> Result<Worktree> {
    let base = base_commit(folder).await;
    let names = branches(folder).await?;
    let slug = free_slug(&slug_of(title), |slug| {
        let root = worktrees.join(slug);
        names.contains(&format!("{BRANCH_PREFIX}{slug}"))
            || taken.iter().any(|folder| folder.starts_with(&root))
            || root.exists()
    });
    let branch = format!("{BRANCH_PREFIX}{slug}");
    let root = worktrees.join(slug);
    tokio::fs::create_dir_all(worktrees)
        .await
        .context("failed to create the worktrees folder")?;
    git(
        folder,
        [
            OsStr::new("worktree"),
            OsStr::new("add"),
            OsStr::new("--quiet"),
            OsStr::new("--no-track"),
            OsStr::new("-b"),
            OsStr::new(&branch),
            root.as_os_str(),
            OsStr::new(&base),
        ],
    )
    .await?;
    let prefix = git(folder, ["rev-parse", "--show-prefix"]).await?;
    let worktree = Worktree {
        folder: root.join(prefix.trim()),
        branch,
    };
    copy_included(folder, &worktree.folder).await?;
    Ok(worktree)
}

pub async fn remove_worktree(folder: &Path, branch: Option<&str>) -> Result<bool> {
    let root = root_of(folder).await?;
    let branch = match branch {
        Some(branch) if has_branch(&root, branch).await => Some(branch),
        _ => None,
    };
    if is_dirty(&root).await? || has_own_commits(&root, branch).await? {
        return Ok(false);
    }
    let repository = take_away(&root).await?;
    if let Some(branch) = branch.filter(|branch| branch.starts_with(BRANCH_PREFIX)) {
        git(&repository, ["branch", "-D", branch]).await?;
    }
    Ok(true)
}

pub async fn clear_worktree(folder: &Path) -> Result<Option<Head>> {
    let root = root_of(folder).await?;
    let named = git(&root, ["symbolic-ref", "--short", "--quiet", "HEAD"]).await;
    let branch = named.ok().map(|branch| branch.trim().to_owned());
    let would_lose_commits = branch.is_none() && has_own_commits(&root, None).await?;
    if would_lose_commits || is_dirty(&root).await? {
        return Ok(None);
    }
    let commit = git(&root, ["rev-parse", "HEAD"]).await?.trim().to_owned();
    take_away(&root).await?;
    Ok(Some(Head { commit, branch }))
}

pub async fn restore_worktree(repository: &Path, folder: &Path, head: &Head) -> Result<()> {
    let prefix = git(repository, ["rev-parse", "--show-prefix"]).await?;
    let depth = Path::new(prefix.trim()).components().count();
    let root = folder.ancestors().nth(depth).unwrap_or(folder);
    let add = ["worktree", "add", "--quiet"].map(OsStr::new);
    let on_branch = match &head.branch {
        Some(branch) => {
            let place = [root.as_os_str(), OsStr::new(branch)];
            git(repository, add.into_iter().chain(place)).await.is_ok()
        }
        None => false,
    };
    if !on_branch {
        let place = [
            OsStr::new("--detach"),
            root.as_os_str(),
            OsStr::new(&head.commit),
        ];
        git(repository, add.into_iter().chain(place)).await?;
    }
    copy_included(repository, folder).await
}

pub async fn remove_spare_branch(repository: &Path, branch: &str) -> Result<()> {
    if branch.starts_with(BRANCH_PREFIX)
        && has_branch(repository, branch).await
        && !has_own_commits(repository, Some(branch)).await?
    {
        git(repository, ["branch", "-D", branch]).await?;
    }
    Ok(())
}

pub fn is_taken_away(folder: &Path) -> bool {
    let name = folder.file_name().and_then(OsStr::to_str);
    name.is_some_and(|name| name.starts_with(REMOVED_PREFIX))
}

async fn take_away(root: &Path) -> Result<PathBuf> {
    let common = git(
        root,
        ["rev-parse", "--path-format=absolute", "--git-common-dir"],
    )
    .await?;
    let common = PathBuf::from(common.trim());
    let removed = root.with_file_name(format!("{REMOVED_PREFIX}{}", Uuid::new_v4()));
    tokio::fs::rename(root, &removed)
        .await
        .context("failed to move the worktree away")?;
    let remove = ["worktree", "remove"].map(OsStr::new);
    git(&common, remove.into_iter().chain([root.as_os_str()])).await?;
    tokio::spawn(tokio::fs::remove_dir_all(removed));
    Ok(common)
}

async fn root_of(folder: &Path) -> Result<PathBuf> {
    let root = git(folder, ["rev-parse", "--show-toplevel"]).await?;
    Ok(PathBuf::from(root.trim()))
}

async fn is_dirty(folder: &Path) -> Result<bool> {
    let status = git(folder, ["status", "--porcelain"]).await?;
    Ok(!status.trim().is_empty())
}

async fn has_branch(folder: &Path, branch: &str) -> bool {
    let reference = format!("refs/heads/{branch}");
    git(folder, ["rev-parse", "--verify", "--quiet", &reference])
        .await
        .is_ok()
}

async fn has_own_commits(folder: &Path, branch: Option<&str>) -> Result<bool> {
    let mut args = vec![
        "rev-list".to_owned(),
        "--count".to_owned(),
        "HEAD".to_owned(),
    ];
    args.extend(branch.map(str::to_owned));
    args.push("--not".to_owned());
    args.extend(branch.map(|branch| format!("--exclude={branch}")));
    args.extend(["--branches", "--remotes", "--tags"].map(str::to_owned));
    Ok(git(folder, args).await?.trim() != "0")
}

#[derive(Debug)]
pub struct Snapshots<'a> {
    pub folder: &'a Path,
    pub store: &'a Path,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Restore {
    pub tree: String,
    pub paths: Vec<String>,
}

impl Snapshots<'_> {
    pub async fn take(&self) -> Result<String> {
        let current = git(self.folder, ["rev-parse", "--git-path", "index"]).await?;
        let index = Index::new(self.store).await?;
        index.copy_from(self.folder.join(current.trim())).await;
        self.run(Some(&index), &["add", "--all", "--", "."]).await?;
        let tree = self.run(Some(&index), &["write-tree"]).await?;
        Ok(tree.trim().to_owned())
    }

    pub async fn changes(&self, before: &str, after: &str) -> Result<Vec<FileChange>> {
        if before == after {
            return Ok(Vec::new());
        }
        let args = [
            "diff-tree",
            "-r",
            "-z",
            "--numstat",
            "--no-renames",
            "--relative",
            before,
            after,
        ];
        Ok(parse_numstat(&self.run(None, &args).await?))
    }

    pub async fn diffs(&self, before: &str, after: &str) -> Result<Vec<FileDiff>> {
        let args = [
            "diff-tree",
            "-r",
            "--patch",
            "--no-renames",
            "--no-ext-diff",
            "--no-color",
            "--relative",
            before,
            after,
        ];
        let patch = self.run(None, &args).await?;
        let diffs = self
            .changes(before, after)
            .await?
            .into_iter()
            .zip(split_patch(&patch))
            .map(|(change, diff)| FileDiff { change, diff })
            .collect();
        Ok(diffs)
    }

    pub async fn uncommitted(&self) -> Result<Vec<FileDiff>> {
        let head = self.head().await?;
        let now = self.take().await?;
        self.diffs(&head, &now).await
    }

    pub async fn revert(&self, paths: &[String]) -> Result<()> {
        if paths.is_empty() {
            bail!("choose at least one file to revert");
        }
        for path in paths {
            let candidate = Path::new(path);
            if candidate.is_absolute()
                || candidate
                    .components()
                    .any(|part| matches!(part, std::path::Component::ParentDir))
            {
                bail!("invalid path: {path}");
            }
        }
        let head = self.head().await?;
        self.restore(&Restore {
            tree: head,
            paths: paths.to_vec(),
        })
        .await
    }

    pub async fn restore(&self, restore: &Restore) -> Result<()> {
        let index = Index::new(self.store).await?;
        self.run(Some(&index), &["read-tree", &restore.tree])
            .await?;
        let listed = self.run(Some(&index), &["ls-files", "-z"]).await?;
        let existing: HashSet<&str> = split_nul(&listed).collect();
        let (kept, created): (Vec<&String>, Vec<&String>) = restore
            .paths
            .iter()
            .partition(|path| existing.contains(path.as_str()));
        let mut cmd = self
            .command(
                Some(&index),
                &["checkout-index", "--force", "-z", "--stdin"],
            )
            .await?;
        let paths: Vec<&str> = kept.iter().map(|path| path.as_str()).collect();
        run_with_input(&mut cmd, paths.join("\0").as_bytes()).await?;
        for path in created {
            let _ = tokio::fs::remove_file(self.folder.join(path)).await;
        }
        Ok(())
    }

    async fn head(&self) -> Result<String> {
        if git(self.folder, ["rev-parse", "--is-inside-work-tree"])
            .await
            .is_err()
        {
            bail!("this folder is not a git repository");
        }
        let head = ["rev-parse", "--verify", "--quiet", "HEAD^{tree}"];
        match git(self.folder, head).await {
            Ok(tree) => Ok(tree.trim().to_owned()),
            Err(_) => self.empty_tree().await,
        }
    }

    async fn empty_tree(&self) -> Result<String> {
        let tree = self.run(None, &["hash-object", "-t", "tree", "--stdin"]);
        Ok(tree.await?.trim().to_owned())
    }

    async fn run(&self, index: Option<&Index>, args: &[&str]) -> Result<String> {
        run(&mut self.command(index, args).await?).await
    }

    async fn command(&self, index: Option<&Index>, args: &[&str]) -> Result<Command> {
        let objects = git(
            self.folder,
            [
                "rev-parse",
                "--path-format=absolute",
                "--git-path",
                "objects",
            ],
        )
        .await?;
        let mut cmd = command(self.folder).await?;
        cmd.env("GIT_OBJECT_DIRECTORY", self.store)
            .env("GIT_ALTERNATE_OBJECT_DIRECTORIES", objects.trim())
            .args(args);
        if let Some(index) = index {
            cmd.env("GIT_INDEX_FILE", &index.0);
        }
        Ok(cmd)
    }
}

#[derive(Debug)]
struct Index(PathBuf);

impl Index {
    async fn new(store: &Path) -> Result<Self> {
        tokio::fs::create_dir_all(store)
            .await
            .context("failed to create the snapshot folder")?;
        Ok(Self(store.join(format!("index-{}", Uuid::new_v4()))))
    }

    async fn copy_from(&self, source: PathBuf) {
        let target = self.0.clone();
        let copied = tokio::task::spawn_blocking(move || copy_keeping_time(&source, &target)).await;
        if !matches!(copied, Ok(Ok(()))) {
            let _ = tokio::fs::remove_file(&self.0).await;
        }
    }
}

impl Drop for Index {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}

fn copy_keeping_time(source: &Path, target: &Path) -> io::Result<()> {
    let modified = std::fs::metadata(source)?.modified()?;
    std::fs::copy(source, target)?;
    std::fs::File::options()
        .write(true)
        .open(target)?
        .set_modified(modified)
}

async fn base_commit(folder: &Path) -> String {
    let remote_head = ["symbolic-ref", "--short", "refs/remotes/origin/HEAD"];
    let Ok(remote) = git(folder, remote_head).await else {
        return "HEAD".to_owned();
    };
    let remote = remote.trim().to_owned();
    let name = remote.trim_start_matches("origin/");
    let fetch = git(folder, ["fetch", "--quiet", "origin", name]);
    let _ = tokio::time::timeout(FETCH_TIMEOUT, fetch).await;
    remote
}

async fn copy_included(folder: &Path, worktree: &Path) -> Result<()> {
    if !folder.join(INCLUDE_FILE).is_file() {
        return Ok(());
    }
    let exclude = format!("--exclude-from={INCLUDE_FILE}");
    let args = ["ls-files", "--others", "--ignored", "-z", &exclude];
    let included = git(folder, args).await?;
    for path in split_nul(&included) {
        let target = worktree.join(path);
        if let Some(parent) = target.parent() {
            tokio::fs::create_dir_all(parent)
                .await
                .with_context(|| format!("failed to create {}", parent.display()))?;
        }
        tokio::fs::copy(folder.join(path), &target)
            .await
            .with_context(|| format!("failed to copy {path} to the worktree"))?;
    }
    Ok(())
}

async fn git<A: AsRef<OsStr>>(folder: &Path, args: impl IntoIterator<Item = A>) -> Result<String> {
    run(command(folder).await?.args(args)).await
}

async fn command(folder: &Path) -> Result<Command> {
    let mut cmd = shell::command("git").await?;
    cmd.current_dir(folder)
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("GIT_OPTIONAL_LOCKS", "0");
    Ok(cmd)
}

async fn run(cmd: &mut Command) -> Result<String> {
    run_with_input(cmd, &[]).await
}

async fn run_with_input(cmd: &mut Command, input: &[u8]) -> Result<String> {
    let mut child = cmd
        .stdin(Stdio::piped())
        .spawn()
        .context("failed to run git")?;
    let mut stdin = child.stdin.take().expect("stdin is piped");
    let _ = stdin.write_all(input).await;
    drop(stdin);
    let output = child
        .wait_with_output()
        .await
        .context("failed to run git")?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        bail!("git failed: {}", stderr.trim());
    }
    Ok(String::from_utf8_lossy(&output.stdout).into_owned())
}

fn split_nul(output: &str) -> impl Iterator<Item = &str> {
    output.split('\0').filter(|part| !part.is_empty())
}

fn parse_numstat(output: &str) -> Vec<FileChange> {
    split_nul(output)
        .filter_map(|line| {
            let mut fields = line.splitn(3, '\t');
            let added = fields.next()?.parse().unwrap_or(0);
            let removed = fields.next()?.parse().unwrap_or(0);
            let path = fields.next()?.to_owned();
            Some(FileChange {
                path,
                added,
                removed,
            })
        })
        .collect()
}

fn split_patch(patch: &str) -> Vec<String> {
    let mut files: Vec<String> = Vec::new();
    let mut is_in_hunk = false;
    for line in patch.lines() {
        if line.starts_with("diff --git ") {
            files.push(String::new());
            is_in_hunk = false;
            continue;
        }
        is_in_hunk = is_in_hunk || line.starts_with("@@");
        if let Some(diff) = files.last_mut().filter(|_| is_in_hunk) {
            diff.push_str(line);
            diff.push('\n');
        }
    }
    files
        .into_iter()
        .map(|diff| {
            if diff.len() <= DIFF_MAX_BYTES {
                diff
            } else {
                String::new()
            }
        })
        .collect()
}

fn slug_of(title: &str) -> String {
    let lowercase = title.to_lowercase();
    let words: Vec<&str> = lowercase
        .split(|letter: char| !letter.is_ascii_alphanumeric())
        .filter(|word| !word.is_empty())
        .take(BRANCH_WORDS)
        .collect();
    if words.is_empty() {
        return "session".to_owned();
    }
    words.join("-")
}

fn free_slug(slug: &str, is_taken: impl Fn(&str) -> bool) -> String {
    let mut candidate = slug.to_owned();
    let mut number = 2;
    while is_taken(&candidate) {
        candidate = format!("{slug}-{number}");
        number += 1;
    }
    candidate
}

#[cfg(test)]
pub mod tests {
    use std::time::SystemTime;

    use super::*;
    use crate::daemon::tests::scratch_dir;

    const PAST_SECOND: Duration = Duration::from_secs(1_600_000_000);

    pub async fn repository() -> PathBuf {
        let folder = scratch_dir().join("repo");
        std::fs::create_dir_all(&folder).unwrap();
        git(&folder, ["init", "--quiet", "--initial-branch=main"])
            .await
            .unwrap();
        git(&folder, ["config", "core.autocrlf", "false"])
            .await
            .unwrap();
        std::fs::write(folder.join("a.txt"), "one\ntwo\n").unwrap();
        commit(&folder).await;
        folder
    }

    pub async fn create_branch(folder: &Path, branch: &str) {
        git(folder, ["switch", "--quiet", "--create", branch])
            .await
            .unwrap();
    }

    pub async fn commit(folder: &Path) {
        git(folder, ["add", "."]).await.unwrap();
        let identity = ["-c", "user.name=mino", "-c", "user.email=mino@example.com"];
        let args = [
            "-c",
            "commit.gpgsign=false",
            "commit",
            "--quiet",
            "-m",
            "start",
        ];
        git(folder, identity.into_iter().chain(args)).await.unwrap();
    }

    #[tokio::test]
    async fn files_are_the_ones_on_disk_that_are_not_ignored() {
        let folder = repository().await;
        std::fs::write(folder.join(".gitignore"), "*.log\n").unwrap();
        std::fs::write(folder.join("kept.txt"), "").unwrap();
        commit(&folder).await;
        std::fs::remove_file(folder.join("a.txt")).unwrap();
        std::fs::write(folder.join("new.txt"), "").unwrap();
        std::fs::write(folder.join("build.log"), "").unwrap();
        assert_eq!(
            files(&folder).await.unwrap(),
            [".gitignore", "kept.txt", "new.txt"]
        );
    }

    #[tokio::test]
    async fn snapshots_see_every_change_and_leave_the_repository_alone() {
        let folder = repository().await;
        let store = scratch_dir().join("objects");
        let snapshots = Snapshots {
            folder: &folder,
            store: &store,
        };
        let before = snapshots.take().await.unwrap();
        std::fs::write(folder.join("a.txt"), "one\nTWO\n").unwrap();
        std::fs::write(folder.join("new file.txt"), "hi\n").unwrap();
        let after = snapshots.take().await.unwrap();

        let changes = snapshots.changes(&before, &after).await.unwrap();
        let summary: Vec<(&str, u32, u32)> = changes
            .iter()
            .map(|change| (change.path.as_str(), change.added, change.removed))
            .collect();
        assert_eq!(summary, [("a.txt", 1, 1), ("new file.txt", 1, 0)]);
        let diffs = snapshots.diffs(&before, &after).await.unwrap();
        assert_eq!(diffs[0].diff, "@@ -1,2 +1,2 @@\n one\n-two\n+TWO\n");
        assert!(git(&folder, ["diff", "--cached", "--quiet"]).await.is_ok());
        assert!(git(&folder, ["cat-file", "-e", &after]).await.is_err());
    }

    #[tokio::test]
    async fn snapshots_see_same_size_edits_in_the_second_the_index_was_written() {
        let folder = repository().await;
        git(&folder, ["config", "core.trustctime", "false"])
            .await
            .unwrap();
        let file = folder.join("a.txt");
        let second = SystemTime::UNIX_EPOCH + PAST_SECOND;
        set_modified(&file, second + Duration::from_millis(100));
        git(&folder, ["add", "a.txt"]).await.unwrap();
        set_modified(
            &folder.join(".git").join("index"),
            second + Duration::from_millis(200),
        );
        let store = scratch_dir().join("objects");
        let snapshots = Snapshots {
            folder: &folder,
            store: &store,
        };

        let before = snapshots.take().await.unwrap();
        std::fs::write(&file, "one\nTWO\n").unwrap();
        set_modified(&file, second + Duration::from_millis(500));
        let after = snapshots.take().await.unwrap();

        let changes = snapshots.changes(&before, &after).await.unwrap();
        let paths: Vec<&str> = changes.iter().map(|change| change.path.as_str()).collect();
        assert_eq!(paths, ["a.txt"]);
    }

    fn set_modified(path: &Path, time: SystemTime) {
        std::fs::File::options()
            .write(true)
            .open(path)
            .unwrap()
            .set_modified(time)
            .unwrap();
    }

    #[tokio::test]
    async fn uncommitted_changes_cover_edited_new_and_deleted_files() {
        let folder = repository().await;
        std::fs::write(folder.join("gone.txt"), "bye\n").unwrap();
        commit(&folder).await;
        std::fs::write(folder.join("a.txt"), "one\nTWO\n").unwrap();
        std::fs::write(folder.join("new.txt"), "hi\n").unwrap();
        std::fs::remove_file(folder.join("gone.txt")).unwrap();
        let store = scratch_dir().join("objects");
        let snapshots = Snapshots {
            folder: &folder,
            store: &store,
        };

        let diffs = snapshots.uncommitted().await.unwrap();
        let summary: Vec<(&str, u32, u32)> = diffs
            .iter()
            .map(|diff| {
                (
                    diff.change.path.as_str(),
                    diff.change.added,
                    diff.change.removed,
                )
            })
            .collect();
        assert_eq!(
            summary,
            [("a.txt", 1, 1), ("gone.txt", 0, 1), ("new.txt", 1, 0)]
        );
    }

    #[tokio::test]
    async fn uncommitted_changes_need_no_commits() {
        let folder = scratch_dir().join("fresh");
        std::fs::create_dir_all(&folder).unwrap();
        git(&folder, ["init", "--quiet"]).await.unwrap();
        std::fs::write(folder.join("a.txt"), "one\n").unwrap();
        let store = scratch_dir().join("objects");
        let snapshots = Snapshots {
            folder: &folder,
            store: &store,
        };

        let diffs = snapshots.uncommitted().await.unwrap();
        assert_eq!(diffs.len(), 1);
        assert_eq!(diffs[0].change.path, "a.txt");
    }

    #[tokio::test]
    async fn uncommitted_changes_need_a_repository() {
        let folder = scratch_dir();
        let store = scratch_dir().join("objects");
        let snapshots = Snapshots {
            folder: &folder,
            store: &store,
        };

        let err = snapshots.uncommitted().await.unwrap_err();
        assert_eq!(err.to_string(), "this folder is not a git repository");
    }

    #[tokio::test]
    async fn restoring_brings_back_edited_and_deleted_files() {
        let folder = repository().await;
        std::fs::write(folder.join("gone.txt"), "still here\n").unwrap();
        let store = scratch_dir().join("objects");
        let snapshots = Snapshots {
            folder: &folder,
            store: &store,
        };
        let tree = snapshots.take().await.unwrap();
        std::fs::write(folder.join("a.txt"), "changed\n").unwrap();
        std::fs::write(folder.join("new.txt"), "hi\n").unwrap();
        std::fs::write(folder.join("mine.txt"), "keep\n").unwrap();
        std::fs::remove_file(folder.join("gone.txt")).unwrap();

        let paths = ["a.txt", "gone.txt", "new.txt"].map(str::to_owned).into();
        snapshots.restore(&Restore { tree, paths }).await.unwrap();
        let read = |name: &str| std::fs::read_to_string(folder.join(name)).ok();
        assert_eq!(read("a.txt").as_deref(), Some("one\ntwo\n"));
        assert_eq!(read("gone.txt").as_deref(), Some("still here\n"));
        assert_eq!(read("new.txt"), None);
        assert_eq!(read("mine.txt").as_deref(), Some("keep\n"));
    }

    #[tokio::test]
    async fn worktrees_get_their_own_branch_and_included_files() {
        let folder = repository().await;
        std::fs::write(folder.join(".gitignore"), ".env\n").unwrap();
        std::fs::write(folder.join(INCLUDE_FILE), ".env\n").unwrap();
        std::fs::write(folder.join(".env"), "KEY=1\n").unwrap();
        let worktrees = scratch_dir().join("worktrees");
        let first = add_worktree(&folder, &worktrees, "Fix the cart total, please", &[])
            .await
            .unwrap();
        let second = add_worktree(&folder, &worktrees, "Fix the cart total again", &[])
            .await
            .unwrap();
        assert_eq!(first.branch, "mino/fix-the-cart-total");
        assert_eq!(second.branch, "mino/fix-the-cart-total-2");
        assert_eq!(branch(&first.folder).await, Some(first.branch.clone()));
        assert_eq!(branch(&folder).await.as_deref(), Some("main"));
        assert!(first.folder.join("a.txt").is_file());
        assert!(first.folder.join(".env").is_file());
    }

    #[tokio::test]
    async fn clean_worktrees_are_removed_with_their_branch() {
        let folder = repository().await;
        let worktrees = scratch_dir().join("worktrees");
        let worktree = add_worktree(&folder, &worktrees, "Tidy up", &[])
            .await
            .unwrap();
        let branch = Some(worktree.branch.as_str());
        assert!(remove_worktree(&worktree.folder, branch).await.unwrap());
        assert!(!worktree.folder.exists());
        assert!(!branches(&folder).await.unwrap().contains(&worktree.branch));
    }

    #[tokio::test]
    async fn worktrees_with_changes_or_unshared_commits_are_kept() {
        let folder = repository().await;
        let worktrees = scratch_dir().join("worktrees");
        let edited = add_worktree(&folder, &worktrees, "Edit", &[])
            .await
            .unwrap();
        std::fs::write(edited.folder.join("a.txt"), "changed\n").unwrap();
        let committed = add_worktree(&folder, &worktrees, "Commit", &[])
            .await
            .unwrap();
        std::fs::write(committed.folder.join("b.txt"), "new\n").unwrap();
        commit(&committed.folder).await;

        let edited_branch = Some(edited.branch.as_str());
        let committed_branch = Some(committed.branch.as_str());
        assert!(
            !remove_worktree(&edited.folder, edited_branch)
                .await
                .unwrap()
        );
        assert!(
            !remove_worktree(&committed.folder, committed_branch)
                .await
                .unwrap()
        );
        assert!(edited.folder.join("a.txt").is_file());
        assert!(branches(&folder).await.unwrap().contains(&committed.branch));
    }

    #[tokio::test]
    async fn merged_worktrees_are_removed() {
        let folder = repository().await;
        let worktrees = scratch_dir().join("worktrees");
        let worktree = add_worktree(&folder, &worktrees, "Merge me", &[])
            .await
            .unwrap();
        std::fs::write(worktree.folder.join("b.txt"), "new\n").unwrap();
        commit(&worktree.folder).await;
        git(&folder, ["merge", "--quiet", "--ff-only", &worktree.branch])
            .await
            .unwrap();
        let branch = Some(worktree.branch.as_str());
        assert!(remove_worktree(&worktree.folder, branch).await.unwrap());
        assert!(folder.join("b.txt").is_file());
    }

    #[tokio::test]
    async fn plain_folders_have_no_branch() {
        let folder = scratch_dir();
        assert_eq!(branch(&folder).await, None);
    }

    #[test]
    fn titles_without_latin_letters_still_name_a_branch() {
        assert_eq!(slug_of("장바구니 합계 고쳐줘"), "session");
        assert_eq!(slug_of("  Fix: README!  "), "fix-readme");
    }

    #[test]
    fn patch_lines_that_look_like_headers_stay_in_their_file() {
        let patch = "diff --git a/x b/x\n--- a/x\n+++ b/x\n@@ -1 +1 @@\n-diff --git a b\n+ok\ndiff --git a/y b/y\nBinary files differ\n";
        assert_eq!(
            split_patch(patch),
            ["@@ -1 +1 @@\n-diff --git a b\n+ok\n", ""]
        );
    }

    async fn head_of(folder: &Path) -> String {
        git(folder, ["rev-parse", "HEAD"]).await.unwrap()
    }

    #[tokio::test]
    async fn cleared_worktrees_come_back_on_their_branch_with_their_commits() {
        let folder = repository().await;
        let worktrees = scratch_dir();
        let worktree = add_worktree(&folder, &worktrees, "Fix", &[]).await.unwrap();
        std::fs::write(worktree.folder.join("fix.txt"), "fixed\n").unwrap();
        commit(&worktree.folder).await;
        let commit = head_of(&worktree.folder).await;

        let head = clear_worktree(&worktree.folder).await.unwrap().unwrap();
        assert!(!worktree.folder.exists());
        assert_eq!(head.branch.as_deref(), Some("mino/fix"));
        restore_worktree(&folder, &worktree.folder, &head)
            .await
            .unwrap();
        assert_eq!(head_of(&worktree.folder).await, commit);
        assert_eq!(branch(&worktree.folder).await.as_deref(), Some("mino/fix"));
        assert!(worktree.folder.join("fix.txt").is_file());
    }

    #[tokio::test]
    async fn cleared_worktrees_come_back_at_their_commit_once_the_branch_is_gone() {
        let folder = repository().await;
        let worktrees = scratch_dir();
        let worktree = add_worktree(&folder, &worktrees, "Fix", &[]).await.unwrap();
        let head = clear_worktree(&worktree.folder).await.unwrap().unwrap();
        remove_spare_branch(&folder, "mino/fix").await.unwrap();
        assert_eq!(branches(&folder).await.unwrap(), ["main"]);

        restore_worktree(&folder, &worktree.folder, &head)
            .await
            .unwrap();
        assert_eq!(head_of(&worktree.folder).await.trim(), head.commit);
    }

    #[tokio::test]
    async fn worktrees_that_hold_the_only_copy_of_work_are_not_cleared() {
        let folder = repository().await;
        let worktrees = scratch_dir();
        let edited = add_worktree(&folder, &worktrees, "Edit", &[])
            .await
            .unwrap();
        std::fs::write(edited.folder.join("new.txt"), "new\n").unwrap();
        assert_eq!(clear_worktree(&edited.folder).await.unwrap(), None);
        assert!(edited.folder.exists());

        let detached = add_worktree(&folder, &worktrees, "Detach", &[])
            .await
            .unwrap();
        git(&detached.folder, ["switch", "--quiet", "--detach"])
            .await
            .unwrap();
        std::fs::write(detached.folder.join("new.txt"), "new\n").unwrap();
        commit(&detached.folder).await;
        assert_eq!(clear_worktree(&detached.folder).await.unwrap(), None);
        assert!(detached.folder.exists());
    }

    #[tokio::test]
    async fn worktrees_of_a_folder_inside_the_repository_come_back_whole() {
        let repository = repository().await;
        let folder = repository.join("apps").join("web");
        std::fs::create_dir_all(&folder).unwrap();
        std::fs::write(folder.join("page.txt"), "page\n").unwrap();
        commit(&repository).await;
        let worktree = add_worktree(&folder, &scratch_dir(), "Fix", &[])
            .await
            .unwrap();
        let head = clear_worktree(&worktree.folder).await.unwrap().unwrap();
        restore_worktree(&folder, &worktree.folder, &head)
            .await
            .unwrap();
        assert!(worktree.folder.join("page.txt").is_file());
    }

    #[tokio::test]
    async fn the_folder_of_a_cleared_worktree_is_not_given_away() {
        let folder = repository().await;
        let worktrees = scratch_dir();
        let taken = [worktrees.join("fix")];
        let worktree = add_worktree(&folder, &worktrees, "Fix", &taken)
            .await
            .unwrap();
        assert_eq!(worktree.folder, worktrees.join("fix-2"));
    }
}
