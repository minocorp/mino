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
            Some("retry_update") => retry_delay(update),
            Some("session_notice" | "notice") if is_retry_notice(update) => retry_delay(update),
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

fn retry_delay(update: &Value) -> Option<Delay> {
    if matches!(
        update["status"].as_str(),
        Some("completed" | "failed" | "cancelled")
    ) {
        return None;
    }
    Some(Delay::Retrying {
        attempt: count(&update["attempt"]),
        limit: count(&update["limit"]).or_else(|| count(&update["maxAttempts"])),
    })
}

fn is_retry_notice(update: &Value) -> bool {
    let kind = update["kind"].as_str().or_else(|| update["type"].as_str());
    matches!(kind, Some("retry" | "retrying"))
}

fn count(value: &Value) -> Option<u32> {
    value.as_u64().and_then(|value| u32::try_from(value).ok())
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

    #[test]
    fn retry_notices_and_updates_track_retrying_delay_until_next_activity() {
        let mut meter = Meter::default();
        let notice = json!({
            "sessionUpdate": "notice",
            "kind": "retrying",
            "attempt": 2,
            "limit": 5,
        });
        assert_eq!(
            meter.read(&notice),
            [Output::Delayed {
                delay: Some(Delay::Retrying {
                    attempt: Some(2),
                    limit: Some(5),
                }),
            }]
        );
        let unrelated = json!({"sessionUpdate": "notice", "kind": "info"});
        assert_eq!(meter.read(&unrelated), []);
        let chunk = json!({"sessionUpdate": "agent_message_chunk"});
        assert_eq!(meter.read(&chunk), [Output::Delayed { delay: None }]);

        let retry = json!({
            "sessionUpdate": "retry_update",
            "attempt": 1,
            "maxAttempts": 3,
        });
        assert_eq!(
            meter.read(&retry),
            [Output::Delayed {
                delay: Some(Delay::Retrying {
                    attempt: Some(1),
                    limit: Some(3),
                }),
            }]
        );
        let done = json!({"sessionUpdate": "retry_update", "status": "completed"});
        assert_eq!(meter.read(&done), [Output::Delayed { delay: None }]);
    }
}
