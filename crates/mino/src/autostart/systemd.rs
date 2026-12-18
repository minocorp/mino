use std::path::{Path, PathBuf};
use std::process::Command;

use anyhow::{Context, Result};

use mino_client::Paths;

use crate::autostart::{Start, remove_file, run, write_file};

const UNIT: &str = "mino.service";

pub fn install(paths: &Paths, start: Start) -> Result<()> {
    enable()?;
    systemctl(&["start", UNIT])?;
    if start == Start::AtBoot {
        enable_linger(paths)?;
    }
    Ok(())
}

pub fn uninstall(paths: &Paths) -> Result<()> {
    let _ = systemctl(&["stop", UNIT]);
    disable()?;
    disable_linger(paths)
}

pub fn enable() -> Result<()> {
    write_file(&unit_file()?, &unit(&mino_client::daemon_executable()?))?;
    systemctl(&["daemon-reload"])?;
    systemctl(&["enable", UNIT])
}

pub fn disable() -> Result<()> {
    let _ = systemctl(&["disable", UNIT]);
    remove_file(&unit_file()?)?;
    systemctl(&["daemon-reload"])
}

pub fn is_enabled() -> bool {
    unit_file().is_ok_and(|file| file.is_file())
}

fn unit_file() -> Result<PathBuf> {
    let config = dirs::config_dir().context("failed to find XDG config directory")?;
    Ok(config.join("systemd/user").join(UNIT))
}

fn unit(program: &Path) -> String {
    format!(
        "[Unit]\nDescription=mino daemon\n\n[Service]\nExecStart={}\nRestart=on-failure\n\n[Install]\nWantedBy=default.target\n",
        systemd_quote(program)
    )
}

fn systemd_quote(path: &Path) -> String {
    let escaped = path
        .display()
        .to_string()
        .replace('\\', "\\\\")
        .replace('"', "\\\"")
        .replace('%', "%%");
    format!("\"{escaped}\"")
}

fn systemctl(args: &[&str]) -> Result<()> {
    run(Command::new("systemctl").arg("--user").args(args))
}

fn enable_linger(paths: &Paths) -> Result<()> {
    if is_lingering() {
        return Ok(());
    }
    run(Command::new("loginctl").arg("enable-linger"))?;
    std::fs::write(linger_marker(paths), "").context("failed to record linger")
}

fn disable_linger(paths: &Paths) -> Result<()> {
    let marker = linger_marker(paths);
    if !marker.exists() {
        return Ok(());
    }
    run(Command::new("loginctl").arg("disable-linger"))?;
    remove_file(&marker)
}

fn is_lingering() -> bool {
    let uid = rustix::process::getuid().as_raw().to_string();
    Command::new("loginctl")
        .args(["show-user", &uid, "--property=Linger", "--value"])
        .output()
        .is_ok_and(|output| output.stdout.trim_ascii() == b"yes")
}

fn linger_marker(paths: &Paths) -> PathBuf {
    paths.data.join("linger-enabled-by-mino")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unit_quotes_the_daemon_path() {
        let unit = unit(Path::new("/opt/my apps/100%/mino-daemon"));
        assert!(unit.contains("ExecStart=\"/opt/my apps/100%%/mino-daemon\"\n"));
        assert!(unit.contains("Restart=on-failure"));
    }
}
