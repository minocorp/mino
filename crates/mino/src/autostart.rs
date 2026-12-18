#[cfg(target_os = "macos")]
mod launchd;
#[cfg(windows)]
mod registry;
#[cfg(all(unix, not(target_os = "macos")))]
mod systemd;

use std::process::Command;

use anyhow::{Context, Result, bail};

use mino_client::Paths;

#[cfg(target_os = "macos")]
use crate::autostart::launchd as platform;
#[cfg(windows)]
use crate::autostart::registry as platform;
#[cfg(all(unix, not(target_os = "macos")))]
use crate::autostart::systemd as platform;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Start {
    AtLogin,
    AtBoot,
}

pub fn install(paths: &Paths, start: Start) -> Result<()> {
    platform::install(paths, start)
}

pub fn uninstall(paths: &Paths) -> Result<()> {
    platform::uninstall(paths)
}

pub fn enable() -> Result<()> {
    platform::enable()
}

pub fn disable() -> Result<()> {
    platform::disable()
}

pub fn is_enabled() -> bool {
    platform::is_enabled()
}

fn run(cmd: &mut Command) -> Result<()> {
    let program = cmd.get_program().to_string_lossy().into_owned();
    let output = cmd
        .output()
        .with_context(|| format!("failed to run {program}"))?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        bail!("{program} failed: {}", stderr.trim());
    }
    Ok(())
}

#[cfg(unix)]
fn write_file(path: &std::path::Path, contents: &str) -> Result<()> {
    let dir = path.parent().context("autostart file has no directory")?;
    std::fs::create_dir_all(dir).with_context(|| format!("failed to create {}", dir.display()))?;
    std::fs::write(path, contents).with_context(|| format!("failed to write {}", path.display()))
}

#[cfg(unix)]
fn remove_file(path: &std::path::Path) -> Result<()> {
    match std::fs::remove_file(path) {
        Err(err) if err.kind() != std::io::ErrorKind::NotFound => {
            Err(err).with_context(|| format!("failed to remove {}", path.display()))
        }
        _ => Ok(()),
    }
}
