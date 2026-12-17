use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::{Duration, Instant};

use tokio::sync::Mutex;

use mino_proto::{Agent, AgentCatalog};

use crate::daemon::agent::{Agents, Catalog};

const FRESH_FOR: Duration = Duration::from_mins(5);

#[derive(Debug)]
pub struct Catalogs {
    agents: Arc<dyn Agents>,
    known: Mutex<HashMap<(Agent, PathBuf), Known>>,
}

#[derive(Debug)]
struct Known {
    catalog: Catalog,
    listed_at: Instant,
}

impl Catalogs {
    pub fn new(agents: Arc<dyn Agents>) -> Self {
        Self {
            agents,
            known: Mutex::default(),
        }
    }

    pub async fn list(&self, folder: PathBuf) -> Vec<AgentCatalog> {
        let [first, second] = Agent::ALL;
        let (first, second) = tokio::join!(
            self.catalog(first, folder.clone()),
            self.catalog(second, folder)
        );
        vec![first, second]
    }

    async fn catalog(&self, agent: Agent, folder: PathBuf) -> AgentCatalog {
        let key = (agent, folder);
        if let Some(known) = self.known.lock().await.get(&key)
            && known.listed_at.elapsed() < FRESH_FOR
        {
            return listed(agent, known.catalog.clone());
        }
        match self.agents.catalog(agent, key.1.clone()).await {
            Ok(catalog) => {
                let known = Known {
                    catalog: catalog.clone(),
                    listed_at: Instant::now(),
                };
                self.known.lock().await.insert(key, known);
                listed(agent, catalog)
            }
            Err(err) => AgentCatalog {
                error: Some(format!("{err:#}")),
                ..listed(agent, Catalog::default())
            },
        }
    }
}

fn listed(agent: Agent, catalog: Catalog) -> AgentCatalog {
    AgentCatalog {
        agent,
        name: agent.name().to_owned(),
        models: catalog.models,
        commands: catalog.commands,
        error: None,
    }
}
