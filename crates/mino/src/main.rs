mod client;
mod daemon;
mod paths;

use std::process::ExitCode;

use anyhow::Result;
use clap::{Parser, Subcommand};

use mino_core::VERSION;
use mino_proto::{Call, StatusResult};

use crate::client::Client;
use crate::paths::Paths;

const NOT_RUNNING: u8 = 3;

#[derive(Debug, Parser)]
#[command(name = "mino", version = VERSION)]
struct Cli {
    #[command(subcommand)]
    command: Option<Command>,
}

#[derive(Debug, Subcommand)]
enum Command {
    #[command(about = "Run the daemon in this terminal")]
    Daemon,
    #[command(about = "Show whether the daemon is running")]
    Status,
    #[command(about = "Stop the daemon")]
    Stop,
}

#[tokio::main]
async fn main() -> ExitCode {
    match run(Cli::parse()).await {
        Ok(code) => code,
        Err(err) => {
            eprintln!("mino: {err:#}");
            ExitCode::FAILURE
        }
    }
}

async fn run(cli: Cli) -> Result<ExitCode> {
    let paths = Paths::resolve()?;
    match cli.command {
        None => attach(&paths).await,
        Some(Command::Daemon) => daemon::run(&paths).await.map(|()| ExitCode::SUCCESS),
        Some(Command::Status) => status(&paths).await,
        Some(Command::Stop) => stop(&paths).await,
    }
}

async fn attach(paths: &Paths) -> Result<ExitCode> {
    let mut client = Client::connect_or_spawn(paths).await?;
    let status: StatusResult = client.call(Call::Status).await?;
    println!("attached to daemon {} (pid {})", status.version, status.pid);
    if status.version != VERSION {
        println!("daemon differs from this cli ({VERSION}), run `mino stop` and start again");
    }
    println!("no tui yet");
    Ok(ExitCode::SUCCESS)
}

async fn status(paths: &Paths) -> Result<ExitCode> {
    let Some(mut client) = Client::connect(paths).await? else {
        println!("daemon is not running");
        return Ok(ExitCode::from(NOT_RUNNING));
    };
    let status: StatusResult = client.call(Call::Status).await?;
    println!("daemon is running");
    println!("  version  {}", status.version);
    println!("  pid      {}", status.pid);
    println!("  clients  {}", status.clients);
    println!("  uptime   {}s", status.uptime_secs);
    println!("  socket   {}", paths.socket_display());
    Ok(ExitCode::SUCCESS)
}

async fn stop(paths: &Paths) -> Result<ExitCode> {
    let Some(mut client) = Client::connect(paths).await? else {
        println!("daemon is not running");
        return Ok(ExitCode::SUCCESS);
    };
    let _: serde_json::Value = client.call(Call::Stop).await?;
    drop(client);
    Client::wait_until_stopped(paths).await?;
    println!("daemon stopped");
    Ok(ExitCode::SUCCESS)
}
