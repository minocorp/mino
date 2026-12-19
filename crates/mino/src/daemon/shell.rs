use std::collections::HashMap;
use std::ffi::{OsStr, OsString};
use std::path::{Path, PathBuf};
use std::process::Stdio;

use anyhow::{Context, Result};
use tokio::process::Command;
use tokio::sync::OnceCell;

static ENVIRONMENT: OnceCell<Environment> = OnceCell::const_new();

pub type Environment = HashMap<OsString, OsString>;

pub async fn environment() -> &'static Environment {
    ENVIRONMENT.get_or_init(login_environment).await
}

pub async fn command(program: &str) -> Result<Command> {
    let environment = environment().await;
    let path = find_program(program, search_path(environment))
        .with_context(|| format!("{program} is not installed on this host"))?;
    let mut cmd = Command::new(path);
    cmd.env_clear()
        .envs(environment)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true);
    hide_console(&mut cmd);
    Ok(cmd)
}

fn search_path(environment: &Environment) -> Option<&OsString> {
    environment
        .iter()
        .find_map(|(name, value)| is_search_path(name).then_some(value))
}

#[cfg(unix)]
fn is_search_path(name: &OsStr) -> bool {
    name == "PATH"
}

#[cfg(windows)]
fn is_search_path(name: &OsStr) -> bool {
    name.eq_ignore_ascii_case("PATH")
}

fn find_program(program: &str, path: Option<&OsString>) -> Option<PathBuf> {
    std::env::split_paths(path?)
        .flat_map(|dir| candidates(&dir, program))
        .find(|candidate| candidate.is_file())
}

#[cfg(unix)]
fn candidates(dir: &Path, program: &str) -> Vec<PathBuf> {
    vec![dir.join(program)]
}

#[cfg(windows)]
fn candidates(dir: &Path, program: &str) -> Vec<PathBuf> {
    ["exe", "cmd", "bat"]
        .map(|extension| dir.join(format!("{program}.{extension}")))
        .to_vec()
}

#[cfg(unix)]
fn hide_console(_cmd: &mut Command) {}

#[cfg(windows)]
fn hide_console(cmd: &mut Command) {
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    cmd.creation_flags(CREATE_NO_WINDOW);
}

#[cfg(windows)]
async fn login_environment() -> Environment {
    std::env::vars_os().collect()
}

#[cfg(unix)]
async fn login_environment() -> Environment {
    read_login_environment()
        .await
        .unwrap_or_else(|| std::env::vars_os().collect())
}

#[cfg(unix)]
async fn read_login_environment() -> Option<Environment> {
    const TIMEOUT: std::time::Duration = std::time::Duration::from_secs(10);
    const MARKER: &str = "__MINO_ENVIRONMENT__";
    const INHERITED: [&str; 14] = [
        "HOME",
        "USER",
        "LOGNAME",
        "SHELL",
        "LANG",
        "LC_ALL",
        "TMPDIR",
        "PATH",
        "SSH_AUTH_SOCK",
        "XDG_RUNTIME_DIR",
        "DBUS_SESSION_BUS_ADDRESS",
        "DISPLAY",
        "WAYLAND_DISPLAY",
        "MINO_HOME",
    ];

    let shell = std::env::var_os("SHELL").unwrap_or_else(|| "/bin/sh".into());
    let inherited = INHERITED
        .iter()
        .filter_map(|name| Some((name, std::env::var_os(name)?)));
    let output = Command::new(shell)
        .args(["-ilc", &format!("printf '{MARKER}'; env -0")])
        .env_clear()
        .envs(inherited)
        .stdin(Stdio::null())
        .stderr(Stdio::null())
        .kill_on_drop(true)
        .output();
    let output = tokio::time::timeout(TIMEOUT, output).await.ok()?.ok()?;
    let environment = parse_environment(&output.stdout, MARKER.as_bytes())?;
    environment
        .contains_key(OsStr::new("PATH"))
        .then_some(environment)
}

#[cfg(unix)]
fn parse_environment(output: &[u8], marker: &[u8]) -> Option<Environment> {
    use std::os::unix::ffi::OsStrExt;

    let start = output
        .windows(marker.len())
        .position(|window| window == marker)?;
    let variables = output[start + marker.len()..]
        .split(|byte| *byte == 0)
        .filter_map(|variable| {
            let equals = variable.iter().position(|byte| *byte == b'=')?;
            let (name, value) = (&variable[..equals], &variable[equals + 1..]);
            Some((
                OsStr::from_bytes(name).to_owned(),
                OsStr::from_bytes(value).to_owned(),
            ))
        })
        .collect();
    Some(variables)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[cfg(unix)]
    #[test]
    fn environment_starts_after_the_marker() {
        let output = b"welcome=back\nMARKPATH=/bin:/usr/bin\0NOTE=a=b\nc\0";
        let environment = parse_environment(output, b"MARK").unwrap();
        assert_eq!(environment.len(), 2);
        assert_eq!(environment[OsStr::new("PATH")], "/bin:/usr/bin");
        assert_eq!(environment[OsStr::new("NOTE")], "a=b\nc");
    }

    #[tokio::test]
    async fn installed_programs_are_found() {
        assert!(command("git").await.is_ok());
    }

    #[tokio::test]
    async fn missing_programs_are_named_in_the_error() {
        let err = command("mino-no-such-program").await.unwrap_err();
        assert_eq!(
            err.to_string(),
            "mino-no-such-program is not installed on this host"
        );
    }
}
