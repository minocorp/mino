use std::process::Command;

use anyhow::{Result, bail};

use mino_client::Paths;

use crate::autostart::{Start, run};
use crate::client;

const RUN_KEY: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";
const RUN_VALUE: &str = "mino";

pub fn install(_paths: &Paths, start: Start) -> Result<()> {
    if start == Start::AtBoot {
        bail!("--at-boot is only supported on linux");
    }
    let program = format!("\"{}\"", mino_client::daemon_executable()?.display());
    run(Command::new("reg").args([
        "add", RUN_KEY, "/v", RUN_VALUE, "/t", "REG_SZ", "/d", &program, "/f",
    ]))?;
    client::spawn_daemon()
}

pub fn uninstall(_paths: &Paths) -> Result<()> {
    if !is_registered() {
        return Ok(());
    }
    run(Command::new("reg").args(["delete", RUN_KEY, "/v", RUN_VALUE, "/f"]))
}

fn is_registered() -> bool {
    Command::new("reg")
        .args(["query", RUN_KEY, "/v", RUN_VALUE])
        .output()
        .is_ok_and(|output| output.status.success())
}
