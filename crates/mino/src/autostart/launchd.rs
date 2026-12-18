use std::path::{Path, PathBuf};
use std::process::Command;

use anyhow::{Context, Result, bail};

use mino_client::Paths;

use crate::autostart::{Start, remove_file, run, write_file};

const LABEL: &str = "ai.minocorp.mino.daemon";

pub fn install(_paths: &Paths, start: Start) -> Result<()> {
    if start == Start::AtBoot {
        bail!("--at-boot is only supported on linux");
    }
    enable()?;
    let _ = run(Command::new("launchctl").args(["bootout", &service_target()]));
    run(Command::new("launchctl")
        .arg("bootstrap")
        .arg(gui_domain())
        .arg(launch_agent_file()?))
}

pub fn uninstall(_paths: &Paths) -> Result<()> {
    let _ = run(Command::new("launchctl").args(["bootout", &service_target()]));
    disable()
}

pub fn enable() -> Result<()> {
    write_file(
        &launch_agent_file()?,
        &launch_agent(&mino_client::daemon_executable()?),
    )
}

pub fn disable() -> Result<()> {
    remove_file(&launch_agent_file()?)
}

pub fn is_enabled() -> bool {
    launch_agent_file().is_ok_and(|file| file.is_file())
}

fn launch_agent_file() -> Result<PathBuf> {
    let home = dirs::home_dir().context("failed to find home directory")?;
    Ok(home
        .join("Library/LaunchAgents")
        .join(format!("{LABEL}.plist")))
}

fn launch_agent(program: &Path) -> String {
    let program = xml_escape(&program.display().to_string());
    format!(
        r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>{LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>{program}</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <dict>
    <key>SuccessfulExit</key>
    <false/>
  </dict>
</dict>
</plist>
"#
    )
}

fn gui_domain() -> String {
    format!("gui/{}", rustix::process::getuid().as_raw())
}

fn service_target() -> String {
    format!("{}/{LABEL}", gui_domain())
}

fn xml_escape(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn launch_agent_runs_the_daemon_and_restarts_it_after_a_crash() {
        let plist = launch_agent(Path::new("/Applications/A & B/mino-daemon"));
        assert!(plist.contains("<string>/Applications/A &amp; B/mino-daemon</string>"));
        assert!(plist.contains("<key>SuccessfulExit</key>\n    <false/>"));
    }
}
