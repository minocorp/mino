use std::process::ExitCode;
use std::time::{SystemTime, UNIX_EPOCH};

use anyhow::{Result, bail};
use clap::{Parser, Subcommand};

use mino::autostart::{self, Start};
use mino::client;
use mino::daemon::{self, Log};
use mino::tui;
use mino_client::{Connection, Endpoint, Error, HOME_OVERRIDE_VAR, Notifications, Paths, VERSION};
use mino_proto::{
    DaemonStatus, DaemonStop, Host, HostsList, Status, TailscaleDisable, TailscaleEnable,
    TailscaleEnableParams, TailscaleState, TailscaleStatus,
};

const NOT_RUNNING: u8 = 3;

#[derive(Debug, Parser)]
#[command(name = "mino", version = VERSION)]
struct Cli {
    #[arg(
        long,
        value_name = "NAME_OR_ADDRESS",
        help = "Talk to the daemon on this tailnet machine instead of this one"
    )]
    host: Option<String>,
    #[command(subcommand)]
    command: Option<Command>,
}

#[derive(Debug, Subcommand)]
enum Command {
    #[command(about = "Show whether the daemon is running")]
    Status,
    #[command(about = "Stop the daemon")]
    Stop,
    #[command(about = "List your machines that run mino on the tailnet")]
    Hosts,
    #[command(about = "Run or install the daemon", subcommand)]
    Daemon(DaemonCommand),
    #[command(
        about = "Serve this machine to your devices on the tailnet",
        subcommand
    )]
    Tailscale(TailscaleCommand),
}

#[derive(Debug, Subcommand)]
enum DaemonCommand {
    #[command(about = "Run the daemon in this terminal")]
    Run,
    #[command(about = "Start the daemon automatically")]
    Install {
        #[arg(long, help = "Start at boot instead of at login (linux)")]
        at_boot: bool,
    },
    #[command(about = "Stop starting the daemon automatically")]
    Uninstall,
}

#[derive(Debug, Subcommand)]
enum TailscaleCommand {
    #[command(about = "Accept connections from your devices on the tailnet")]
    Enable {
        #[arg(
            long = "owner",
            value_name = "LOGIN",
            help = "Tailscale login allowed to connect, by default the login of this machine"
        )]
        owners: Vec<String>,
    },
    #[command(about = "Stop accepting tailnet connections")]
    Disable,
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
    if cli.host.is_some() && matches!(cli.command, Some(Command::Daemon(_))) {
        bail!("--host does not apply to daemon commands");
    }
    let endpoint = match &cli.host {
        Some(host) => Endpoint::resolve(host).await?,
        None => Endpoint::Local,
    };
    match cli.command {
        None => attach(&paths, endpoint).await,
        Some(Command::Status) => status(&paths, endpoint).await,
        Some(Command::Stop) => stop(&paths, endpoint).await,
        Some(Command::Hosts) => hosts(&paths, endpoint).await,
        Some(Command::Tailscale(command)) => tailscale(&paths, endpoint, command).await,
        Some(Command::Daemon(command)) => daemon_command(&paths, command).await,
    }
}

async fn attach(paths: &Paths, endpoint: Endpoint) -> Result<ExitCode> {
    let (connection, mut notifications) = open(paths, endpoint).await?;
    tui::run(&connection, &mut notifications).await?;
    Ok(ExitCode::SUCCESS)
}

async fn status(paths: &Paths, endpoint: Endpoint) -> Result<ExitCode> {
    let Some(connection) = connect(paths, endpoint).await? else {
        println!("daemon is not running");
        return Ok(ExitCode::from(NOT_RUNNING));
    };
    let status: Status = connection.request::<DaemonStatus>(&()).await?;
    println!("daemon is running");
    println!("  version    {}", status.version);
    println!("  pid        {}", status.pid);
    println!("  clients    {}", status.clients);
    println!("  uptime     {}s", uptime_secs(&status));
    println!("  tailscale  {}", describe(&status.tailscale));
    if endpoint == Endpoint::Local {
        println!("  socket     {}", paths.socket_display());
    }
    Ok(ExitCode::SUCCESS)
}

async fn stop(paths: &Paths, endpoint: Endpoint) -> Result<ExitCode> {
    let Some(connection) = connect(paths, endpoint).await? else {
        println!("daemon is not running");
        return Ok(ExitCode::SUCCESS);
    };
    connection.request::<DaemonStop>(&()).await?;
    drop(connection);
    if endpoint == Endpoint::Local {
        client::wait_until_stopped(paths).await?;
    }
    println!("daemon stopped");
    Ok(ExitCode::SUCCESS)
}

async fn hosts(paths: &Paths, endpoint: Endpoint) -> Result<ExitCode> {
    let (connection, _) = open(paths, endpoint).await?;
    let hosts: Vec<Host> = connection.request::<HostsList>(&()).await?;
    let width = hosts.iter().map(|host| host.name.len()).max().unwrap_or(0);
    for host in &hosts {
        let addresses: Vec<String> = host
            .endpoints
            .iter()
            .filter_map(|endpoint| match endpoint {
                mino_proto::Endpoint::Tailnet { address } => Some(address.to_string()),
                mino_proto::Endpoint::Unknown => None,
            })
            .collect();
        let marker = if host.is_self { "  (this machine)" } else { "" };
        println!(
            "{:<width$}  {:<8}  {}{marker}",
            host.name,
            host.os,
            addresses.join(", ")
        );
    }
    Ok(ExitCode::SUCCESS)
}

async fn tailscale(
    paths: &Paths,
    endpoint: Endpoint,
    command: TailscaleCommand,
) -> Result<ExitCode> {
    let (connection, _) = open(paths, endpoint).await?;
    let status = match command {
        TailscaleCommand::Enable { owners } => {
            let params = TailscaleEnableParams {
                owners: (!owners.is_empty()).then_some(owners),
            };
            connection.request::<TailscaleEnable>(&params).await?
        }
        TailscaleCommand::Disable => connection.request::<TailscaleDisable>(&()).await?,
    };
    println!("tailscale {}", describe(&status));
    if status.state == TailscaleState::Serving {
        println!("owners {}", status.owners.join(", "));
    }
    Ok(ExitCode::SUCCESS)
}

async fn daemon_command(paths: &Paths, command: DaemonCommand) -> Result<ExitCode> {
    match command {
        DaemonCommand::Run => daemon::run(paths, Log::stderr()).await?,
        DaemonCommand::Install { at_boot } => {
            let start = if at_boot {
                Start::AtBoot
            } else {
                Start::AtLogin
            };
            install(paths, start).await?;
        }
        DaemonCommand::Uninstall => uninstall(paths).await?,
    }
    Ok(ExitCode::SUCCESS)
}

async fn install(paths: &Paths, start: Start) -> Result<()> {
    if paths.is_isolated {
        bail!("unset {HOME_OVERRIDE_VAR} to install the daemon");
    }
    stop_if_running(paths).await?;
    let install_paths = paths.clone();
    tokio::task::spawn_blocking(move || autostart::install(&install_paths, start)).await??;
    client::wait_until_reachable(paths).await?;
    println!("daemon installed");
    Ok(())
}

async fn uninstall(paths: &Paths) -> Result<()> {
    let uninstall_paths = paths.clone();
    tokio::task::spawn_blocking(move || autostart::uninstall(&uninstall_paths)).await??;
    stop_if_running(paths).await?;
    println!("daemon uninstalled");
    Ok(())
}

async fn stop_if_running(paths: &Paths) -> Result<()> {
    let Some(connection) = connect(paths, Endpoint::Local).await? else {
        return Ok(());
    };
    connection.request::<DaemonStop>(&()).await?;
    drop(connection);
    client::wait_until_stopped(paths).await
}

async fn open(paths: &Paths, endpoint: Endpoint) -> Result<(Connection, Notifications)> {
    match endpoint {
        Endpoint::Local => client::open_or_spawn(paths).await,
        Endpoint::Tailnet(_) => Ok(client::open(endpoint, paths).await?),
    }
}

async fn connect(paths: &Paths, endpoint: Endpoint) -> Result<Option<Connection>> {
    match client::open(endpoint, paths).await {
        Ok((connection, _)) => Ok(Some(connection)),
        Err(Error::Unreachable(_)) if endpoint == Endpoint::Local => Ok(None),
        Err(err) => Err(err.into()),
    }
}

fn describe(status: &TailscaleStatus) -> String {
    match status.state {
        TailscaleState::Off => "off".into(),
        TailscaleState::Serving => {
            let addresses: Vec<String> = status.addresses.iter().map(ToString::to_string).collect();
            format!("serving on {}", addresses.join(", "))
        }
        TailscaleState::Unavailable => format!(
            "unavailable: {}",
            status.error.as_deref().unwrap_or("unknown error")
        ),
        TailscaleState::Unknown => "unknown".into(),
    }
}

fn uptime_secs(status: &Status) -> u64 {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |elapsed| elapsed.as_secs());
    now.saturating_sub(status.started_at_secs)
}
