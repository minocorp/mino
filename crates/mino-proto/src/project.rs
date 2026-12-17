use serde::{Deserialize, Serialize};

use crate::rpc::Method;

#[derive(Debug)]
pub struct ProjectsAdd;

impl Method for ProjectsAdd {
    const NAME: &'static str = "projects/add";
    type Params = ProjectsAddParams;
    type Output = Project;
}

#[derive(Debug)]
pub struct ProjectsBranches;

impl Method for ProjectsBranches {
    const NAME: &'static str = "projects/branches";
    type Params = ProjectParams;
    type Output = Vec<String>;
}

#[derive(Debug)]
pub struct FoldersList;

impl Method for FoldersList {
    const NAME: &'static str = "folders/list";
    type Params = FoldersListParams;
    type Output = Folder;
}

#[derive(Debug)]
pub struct FoldersCreate;

impl Method for FoldersCreate {
    const NAME: &'static str = "folders/create";
    type Params = FoldersCreateParams;
    type Output = Folder;
}

#[derive(Debug)]
pub struct FilesSearch;

impl Method for FilesSearch {
    const NAME: &'static str = "files/search";
    type Params = FilesSearchParams;
    type Output = Vec<FileMatch>;
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Project {
    pub id: String,
    pub name: String,
    pub path: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub branch: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct ProjectsAddParams {
    pub path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct ProjectParams {
    pub id: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct FoldersListParams {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct FoldersCreateParams {
    pub parent: String,
    pub name: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Folder {
    pub path: String,
    pub label: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub parent: Option<String>,
    pub is_home: bool,
    pub folders: Vec<Subfolder>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Subfolder {
    pub name: String,
    pub path: String,
    pub is_git: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct FilesSearchParams {
    pub root: FilesRoot,
    pub query: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum FilesRoot {
    Project { id: String },
    Session { id: String },
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct FileMatch {
    pub path: String,
    pub is_folder: bool,
}
