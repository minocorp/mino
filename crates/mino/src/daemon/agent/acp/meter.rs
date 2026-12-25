use serde_json::Value;

use mino_proto::{ContextUsage, Delay};

use crate::daemon::agent::Output;

#[derive(Debug, Default)]
pub struct Meter {
    told: Option<ContextUsage>,
    delay: Option<Delay>,
}

impl Meter {
    pub fn read(&mut self, update: &Value) -> Vec<Output> {
        let context = self.context(update).map(|context| Output::Used { context });
        let delay = self.delayed(update);
        context.into_iter().chain(delay).collect()
    }

    fn context(&mut self, update: &Value) -> Option<ContextUsage> {
        if update["sessionUpdate"] != "usage_update" {
            return None;
        }
        let window_tokens = update["size"].as_u64().filter(|size| *size > 0)?;
        let used_tokens = update["used"].as_u64()?;
        let context = ContextUsage {
            used_tokens,
            window_tokens,
        };
        let is_news = self.told != Some(context);
        is_news.then(|| *self.told.insert(context))
    }

    fn delayed(&mut self, update: &Value) -> Option<Output> {
        let delay = match update["sessionUpdate"].as_str() {
            Some("compaction_update") => match update["status"].as_str() {
                Some("completed" | "failed" | "cancelled") => None,
                Some(_) => Some(Delay::Compacting),
                None => return None,
            },
            Some("agent_message_chunk" | "tool_call") if self.delay.is_some() => None,
            _ => return None,
        };
        let is_news = self.delay != delay;
        self.delay = delay;
        is_news.then_some(Output::Delayed { delay })
    }

    pub fn clear_delay(&mut self) -> Option<Output> {
        self.delay.take().map(|_| Output::Delayed { delay: None })
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn usage_update_emits_only_when_context_changes() {
        let mut meter = Meter::default();
        let update = json!({"sessionUpdate": "usage_update", "used": 100, "size": 1000});
        let expected = [Output::Used {
            context: ContextUsage {
                used_tokens: 100,
                window_tokens: 1000,
            },
        }];
        assert_eq!(meter.read(&update), expected);
        assert_eq!(meter.read(&update), []);
    }

    #[test]
    fn compaction_update_tracks_compacting_delay() {
        let mut meter = Meter::default();
        let started = json!({"sessionUpdate": "compaction_update", "status": "in_progress"});
        let done = json!({"sessionUpdate": "compaction_update", "status": "completed"});
        assert_eq!(
            meter.read(&started),
            [Output::Delayed {
                delay: Some(Delay::Compacting)
            }]
        );
        assert_eq!(meter.read(&done), [Output::Delayed { delay: None }]);
    }
}
