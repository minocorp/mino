#![cfg_attr(windows, windows_subsystem = "windows")]

use std::process::ExitCode;

use mino::daemon::{self, Log};
use mino_client::Paths;

#[tokio::main]
async fn main() -> ExitCode {
    let Ok(paths) = Paths::resolve() else {
        return ExitCode::FAILURE;
    };
    let Ok(log) = Log::open(&paths) else {
        return ExitCode::FAILURE;
    };
    match daemon::run(&paths, log.clone()).await {
        Ok(()) => ExitCode::SUCCESS,
        Err(err) => {
            log.line(format_args!("daemon failed: {err:#}"));
            ExitCode::FAILURE
        }
    }
}
