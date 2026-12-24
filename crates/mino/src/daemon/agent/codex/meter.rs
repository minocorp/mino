use serde_json::Value;

use mino_proto::{ContextUsage, Delay, UsageLimit};

use crate::daemon::agent::Output;

const MAIN_LIMIT: &str = "codex";

#[derive(Debug, Default)]
pub struct Meter {
    told: Option<ContextUsage>,
    delay: Option<Delay>,
}

impl Meter {
    pub fn read(&mut self, method: &str, params: &Value) -> Vec<Output> {
        let context = self
            .context(method, params)
            .map(|context| Output::Used { context });
        let delay = self.delayed(method, params);
        context.into_iter().chain(delay).collect()
    }

    fn context(&mut self, method: &str, params: &Value) -> Option<ContextUsage> {
        if method != "thread/tokenUsage/updated" {
            return None;
        }
        let usage = &params["tokenUsage"];
        let context = ContextUsage {
            used_tokens: usage["last"]["totalTokens"].as_u64()?,
            window_tokens: usage["modelContextWindow"]
                .as_u64()
                .filter(|window| *window > 0)?,
        };
        let is_news = self.told != Some(context);
        is_news.then(|| *self.told.insert(context))
    }

    fn delayed(&mut self, method: &str, params: &Value) -> Option<Output> {
        let is_compaction = params["item"]["type"] == "contextCompaction";
        let delay = match method {
            "item/started" if is_compaction => Some(Delay::Compacting),
            "error" if params["willRetry"] == true => Some(Delay::Retrying {
                attempt: None,
                limit: None,
            }),
            "item/started" | "item/completed" | "item/agentMessage/delta" | "turn/completed" => {
                None
            }
            _ => return None,
        };
        let is_news = self.delay != delay;
        self.delay = delay;
        is_news.then_some(Output::Delayed { delay })
    }
}

pub fn limits_of(params: &Value) -> Vec<UsageLimit> {
    let limits = &params["rateLimits"];
    let is_other = limits["limitId"]
        .as_str()
        .is_some_and(|id| id != MAIN_LIMIT);
    if is_other {
        return Vec::new();
    }
    ["primary", "secondary"]
        .into_iter()
        .filter_map(|name| limit_of(&limits[name]))
        .collect()
}

fn limit_of(window: &Value) -> Option<UsageLimit> {
    let window_mins = window["windowDurationMins"].as_u64()?;
    Some(UsageLimit {
        window_mins: u32::try_from(window_mins).ok()?,
        used_percent: percent(window["usedPercent"].as_f64()?),
        resets_at_ms: window["resetsAt"].as_u64().map(|secs| secs * 1000),
    })
}

#[expect(
    clippy::cast_possible_truncation,
    clippy::cast_sign_loss,
    reason = "the share is clamped to 0 through 100 percent"
)]
fn percent(used: f64) -> u32 {
    used.round().clamp(0.0, 100.0) as u32
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn context_is_told_when_it_changes() {
        let mut meter = Meter::default();
        let usage = json!({"tokenUsage": {"last": {"totalTokens": 90}, "modelContextWindow": 200}});
        let context = ContextUsage {
            used_tokens: 90,
            window_tokens: 200,
        };
        let method = "thread/tokenUsage/updated";
        assert_eq!(meter.read(method, &usage), [Output::Used { context }]);
        assert_eq!(meter.read(method, &usage), []);
    }

    #[test]
    fn delays_end_when_the_agent_goes_on() {
        let mut meter = Meter::default();
        let compaction = json!({"item": {"type": "contextCompaction"}});
        let reasoning = json!({"item": {"type": "reasoning"}});
        let delayed = |delay| [Output::Delayed { delay }];
        assert_eq!(
            meter.read("item/started", &compaction),
            delayed(Some(Delay::Compacting))
        );
        assert_eq!(meter.read("item/completed", &compaction), delayed(None));

        let retrying = Delay::Retrying {
            attempt: None,
            limit: None,
        };
        let error = json!({"willRetry": true});
        assert_eq!(meter.read("error", &error), delayed(Some(retrying)));
        assert_eq!(meter.read("item/started", &reasoning), delayed(None));
    }

    #[test]
    fn only_the_main_limit_is_read() {
        let window = json!({"usedPercent": 41.6, "windowDurationMins": 10_080, "resetsAt": 7});
        let main =
            json!({"rateLimits": {"limitId": "codex", "primary": window, "secondary": null}});
        let limit = UsageLimit {
            window_mins: 10_080,
            used_percent: 42,
            resets_at_ms: Some(7000),
        };
        assert_eq!(limits_of(&main), [limit]);
        let other = json!({"rateLimits": {"limitId": "codex_other", "primary": window}});
        assert_eq!(limits_of(&other), []);
    }
}
