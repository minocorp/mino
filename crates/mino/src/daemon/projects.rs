use std::path::{Component, Path, PathBuf};

use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};
use tokio::sync::{Mutex, watch};
use uuid::Uuid;

use mino_proto::{Folder, Project, Subfolder};

use crate::daemon::{git, stored};

#[derive(Debug)]
pub struct Projects {
    file: PathBuf,
    list: watch::Sender<Vec<Project>>,
    changing: Mutex<()>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SavedProject {
    id: String,
    path: String,
}

impl Projects {
    pub fn new(file: PathBuf, saved: Vec<SavedProject>) -> Self {
        let list = saved.into_iter().map(Project::from).collect();
        Self {
            file,
            list: watch::Sender::new(list),
            changing: Mutex::default(),
        }
    }

    pub fn subscribe(&self) -> watch::Receiver<Vec<Project>> {
        self.list.subscribe()
    }

    pub fn folder(&self, id: &str) -> Result<PathBuf> {
        let list = self.list.borrow();
        let project = list.iter().find(|project| project.id == id);
        Ok(project.context("unknown project")?.path.clone().into())
    }

    pub async fn add(&self, path: &str) -> Result<Project> {
        let _changing = self.changing.lock().await;
        let folder = tokio::fs::canonicalize(path)
            .await
            .with_context(|| format!("failed to open {path}"))?;
        if !folder.is_dir() {
            bail!("{path} is not a folder");
        }
        let folder = dunce::simplified(&folder);
        let path = folder.display().to_string();
        let mut list = self.list.borrow().clone();
        if let Some(project) = list.iter().find(|project| project.path == path) {
            return Ok(project.clone());
        }
        let mut project = Project::from(SavedProject {
            id: Uuid::new_v4().to_string(),
            path,
        });
        project.branch = git::branch(folder).await;
        list.push(project.clone());
        self.save(list).await?;
        Ok(project)
    }

    pub async fn remove(&self, id: &str) -> Result<()> {
        let _changing = self.changing.lock().await;
        let mut list = self.list.borrow().clone();
        list.retain(|project| project.id != id);
        self.save(list).await
    }

    async fn save(&self, list: Vec<Project>) -> Result<()> {
        let saved: Vec<SavedProject> = list.iter().map(SavedProject::from).collect();
        stored::save(&self.file, &saved).await?;
        self.list.send_replace(list);
        Ok(())
    }

    pub async fn refresh(&self) {
        let _changing = self.changing.lock().await;
        let mut list = self.list.borrow().clone();
        for project in &mut list {
            project.branch = git::branch(Path::new(&project.path)).await;
        }
        self.list.send_if_modified(|current| {
            let is_changed = *current != list;
            *current = list;
            is_changed
        });
    }
}

impl From<SavedProject> for Project {
    fn from(saved: SavedProject) -> Self {
        let name = Path::new(&saved.path)
            .file_name()
            .map_or_else(|| saved.path.clone(), |name| name.display().to_string());
        Self {
            id: saved.id,
            name,
            path: saved.path,
            branch: None,
        }
    }
}

impl From<&Project> for SavedProject {
    fn from(project: &Project) -> Self {
        Self {
            id: project.id.clone(),
            path: project.path.clone(),
        }
    }
}

pub fn home() -> Result<PathBuf> {
    dirs::home_dir().context("failed to find the home directory")
}

pub async fn list_folder(path: Option<String>) -> Result<Folder> {
    let path = match path {
        Some(path) => PathBuf::from(path),
        None => home()?,
    };
    let mut entries = tokio::fs::read_dir(&path)
        .await
        .with_context(|| format!("failed to open {}", path.display()))?;
    let mut folders = Vec::new();
    while let Some(entry) = entries.next_entry().await? {
        let name = entry.file_name().to_string_lossy().into_owned();
        let folder = entry.path();
        if name.starts_with('.') || !folder.is_dir() {
            continue;
        }
        folders.push(Subfolder {
            name,
            is_git: folder.join(".git").exists(),
            path: folder.display().to_string(),
        });
    }
    folders.sort_by_key(|folder| folder.name.to_lowercase());
    let home = home()?;
    Ok(Folder {
        label: label(&path, &home),
        parent: path.parent().map(|parent| parent.display().to_string()),
        is_home: path == home,
        path: path.display().to_string(),
        folders,
    })
}

pub async fn create_folder(parent: &str, name: &str) -> Result<Folder> {
    let mut parts = Path::new(name).components();
    let (Some(Component::Normal(name)), None) = (parts.next(), parts.next()) else {
        bail!("a folder name cannot contain a path");
    };
    let path = Path::new(parent).join(name);
    tokio::fs::create_dir_all(&path)
        .await
        .with_context(|| format!("failed to create {}", path.display()))?;
    list_folder(Some(path.display().to_string())).await
}

fn label(path: &Path, home: &Path) -> String {
    match path.strip_prefix(home) {
        Ok(inner) if inner.as_os_str().is_empty() => "~".to_owned(),
        Ok(inner) => Path::new("~").join(inner).display().to_string(),
        Err(_) => path.display().to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::daemon::tests::scratch_dir;

    #[tokio::test]
    async fn adding_the_same_folder_twice_keeps_one_project() {
        let root = scratch_dir();
        let shop = root.join("shop");
        std::fs::create_dir_all(&shop).unwrap();
        let file = root.join("projects.json");
        let projects = Projects::new(file.clone(), Vec::new());
        let path = shop.display().to_string();
        let first = projects.add(&path).await.unwrap();
        let second = projects.add(&path).await.unwrap();
        assert_eq!(first, second);
        assert_eq!(first.name, "shop");
        assert_eq!(first.branch, None);

        let reloaded = Projects::new(file.clone(), stored::load(&file).await.unwrap());
        assert_eq!(*reloaded.subscribe().borrow(), [first]);
    }

    #[tokio::test]
    async fn files_cannot_be_projects() {
        let root = scratch_dir();
        let file = root.join("notes.txt");
        std::fs::write(&file, "").unwrap();
        let projects = Projects::new(root.join("projects.json"), Vec::new());
        assert!(projects.add(&file.display().to_string()).await.is_err());
    }

    #[tokio::test]
    async fn new_folders_open_right_away() {
        let root = scratch_dir();
        let parent = root.display().to_string();
        let folder = create_folder(&parent, "recipes").await.unwrap();
        assert_eq!(folder.folders, Vec::new());
        assert_eq!(folder.parent, Some(parent.clone()));
        assert!(create_folder(&parent, "../escape").await.is_err());
        let listed = list_folder(Some(parent)).await.unwrap();
        assert_eq!(listed.folders[0].name, "recipes");
        assert!(!listed.folders[0].is_git);
    }

    #[test]
    fn paths_below_home_are_shortened() {
        let home = Path::new("/home/me");
        assert_eq!(label(home, home), "~");
        assert_eq!(label(Path::new("/opt/code"), home), "/opt/code");
    }
}
