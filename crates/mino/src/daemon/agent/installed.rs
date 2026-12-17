use std::path::PathBuf;
use std::time::Duration;

use anyhow::{Context, Result};

use mino_proto::Agent;

use crate::daemon::agent::claude::{self, Claude};
use crate::daemon::agent::codex::{self, Codex};
use crate::daemon::agent::{AgentProcess, Agents, Catalog, Launch};
use crate::daemon::tailscale::BoxFuture;

const CATALOG_TIMEOUT: Duration = Duration::from_secs(20);

#[derive(Debug)]
pub struct InstalledAgents;

impl Agents for InstalledAgents {
    fn launch(&self, launch: Launch) -> BoxFuture<'_, Result<AgentProcess>> {
        Box::pin(async move {
            match launch.choice.agent {
                Agent::Claude => {
                    let cmd = claude::launch_command(&launch).await?;
                    AgentProcess::start(cmd, Box::new(Claude::new(&launch)))
                }
                Agent::Codex => {
                    let cmd = codex::launch_command(&launch).await?;
                    AgentProcess::start(cmd, Box::new(Codex::new(&launch)))
                }
            }
        })
    }

    fn catalog(&self, agent: Agent, folder: PathBuf) -> BoxFuture<'_, Result<Catalog>> {
        Box::pin(async move {
            let listing = async {
                match agent {
                    Agent::Claude => claude::catalog(&folder).await,
                    Agent::Codex => codex::catalog(&folder).await,
                }
            };
            tokio::time::timeout(CATALOG_TIMEOUT, listing)
                .await
                .with_context(|| format!("{} did not answer in time", agent.name()))?
        })
    }
}
