mod limits;

use std::path::Path;

use anyhow::Result;
use serde_json::{Value, json};
use tokio::process::Command;
use tokio::sync::mpsc;

use crate::daemon::agent::acp::{self, Acp, Vendor};
use crate::daemon::agent::tools::NAMESPACE;
use crate::daemon::agent::{Catalog, Launch, Output};
use crate::daemon::shell;

const QUESTION_TOOL: &str = "ask_question";
const MCP_TOOL_PREFIX: &str = "mcp_mino_";

#[derive(Debug, Default)]
pub struct Antigravity;

impl Antigravity {
    pub fn protocol(launch: &Launch, mcp_server: Option<Value>) -> Acp {
        Acp::new(launch, Box::new(Self), mcp_server)
    }
}

impl Vendor for Antigravity {
    fn name(&self) -> &'static str {
        "Antigravity"
    }

    fn auth_hint(&self) -> &'static str {
        "sign in to Antigravity by running agy login"
    }

    fn fork_meta(&self, message_id: &str) -> Value {
        json!({"jetbrains": {"air": {"fork": {"messageId": message_id}}}})
    }

    fn session_meta(&self, has_mcp: bool) -> Option<Value> {
        has_mcp.then(|| json!({"antigravity": {"eagerMcpServers": [NAMESPACE]}}))
    }

    fn is_suppressed_tool(&self, name: &str) -> bool {
        name == QUESTION_TOOL || name.starts_with(MCP_TOOL_PREFIX)
    }
}

pub async fn launch_command(launch: &Launch) -> Result<Command> {
    let mut cmd = shell::command("agy").await?;
    cmd.current_dir(&launch.folder)
        .args(["acp", "--dangerously-skip-permissions"]);
    Ok(cmd)
}

pub async fn catalog(folder: &Path) -> Result<Catalog> {
    let mut cmd = shell::command("agy").await?;
    cmd.current_dir(folder).arg("acp");
    let probe = acp::probe_catalog(cmd, &folder.to_path_buf(), &Antigravity).await?;
    if let Some(session_id) = probe.temp_session {
        tokio::spawn(clean_temp_session(session_id));
    }
    Ok(probe.catalog)
}

pub fn spawn_limits(
    model: String,
    outputs: mpsc::UnboundedSender<Output>,
) -> mpsc::UnboundedSender<()> {
    limits::spawn_refresher(model, outputs)
}

async fn clean_temp_session(session_id: String) {
    let Ok(mut cmd) = shell::command("agy").await else {
        return;
    };
    let _ = cmd
        .args(["conversations", "clean", "--yes", &session_id])
        .output()
        .await;
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn vendor_suppresses_question_and_mino_mcp_tools() {
        assert!(Antigravity.is_suppressed_tool("ask_question"));
        assert!(Antigravity.is_suppressed_tool("mcp_mino_show_images"));
        assert!(Antigravity.is_suppressed_tool("mcp_mino_suggest_archive"));
        assert!(!Antigravity.is_suppressed_tool("edit_file"));
    }

    #[test]
    fn fork_meta_uses_nested_jetbrains_air_key() {
        let meta = Antigravity.fork_meta("step-3");
        assert_eq!(meta["jetbrains"]["air"]["fork"]["messageId"], "step-3");
    }
}
