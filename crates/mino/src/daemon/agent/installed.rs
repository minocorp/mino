use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;

use anyhow::{Context, Result};
use tokio::sync::{OnceCell, mpsc};

use mino_proto::Agent;

use crate::daemon::agent::antigravity::{self, Antigravity};
use crate::daemon::agent::claude::{self, Claude};
use crate::daemon::agent::codex::{self, Codex};
use crate::daemon::agent::mcp::McpServer;
use crate::daemon::agent::process::Sideband;
use crate::daemon::agent::{AgentProcess, Agents, Catalog, Launch};
use crate::daemon::tailscale::BoxFuture;

const CATALOG_TIMEOUT: Duration = Duration::from_secs(20);

#[derive(Debug, Default)]
pub struct InstalledAgents {
    mcp: OnceCell<Arc<McpServer>>,
}

impl InstalledAgents {
    async fn mcp_server(&self) -> Result<&Arc<McpServer>> {
        self.mcp
            .get_or_try_init(|| async { McpServer::start().await.map(Arc::new) })
            .await
    }
}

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
                Agent::Antigravity => {
                    let cmd = antigravity::launch_command(&launch).await?;
                    let (sideband_tx, sideband_rx) = mpsc::unbounded_channel();
                    let mcp = self.mcp_server().await?.register(sideband_tx.clone());
                    let config = mcp.config();
                    let turn_done =
                        antigravity::spawn_limits(launch.choice.model.clone(), sideband_tx);
                    let protocol = Antigravity::protocol(&launch, Some(config));
                    let sideband = Sideband {
                        outputs: sideband_rx,
                        mcp: Some(mcp),
                        turn_done: Some(turn_done),
                    };
                    AgentProcess::start_with_sideband(cmd, Box::new(protocol), sideband)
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
                    Agent::Antigravity => antigravity::catalog(&folder).await,
                }
            };
            tokio::time::timeout(CATALOG_TIMEOUT, listing)
                .await
                .with_context(|| format!("{} did not answer in time", agent.name()))?
        })
    }
}
