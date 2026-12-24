use serde_json::Value;

use mino_proto::{ContextUsage, Delay, UsageLimit};

use crate::daemon::agent::{Output, text};

const FIVE_HOURS_MINS: u32 = 5 * 60;
const SEVEN_DAYS_MINS: u32 = 7 * 24 * 60;
const WINDOWS: [(&str, u32); 2] = [
    ("five_hour", FIVE_HOURS_MINS),
    ("seven_day", SEVEN_DAYS_MINS),
];
const SYNTHETIC_MODEL: &str = "<synthetic>";

#[derive(Debug, Default)]
pub struct Meter {
    model: String,
    used_tokens: u64,
    window_tokens: u64,
    told: Option<ContextUsage>,
    delay: Option<Delay>,
}

impl Meter {
    pub fn read(&mut self, message: &Value) -> Vec<Output> {
        match message["type"].as_str() {
            Some("assistant") => self.measure(&message["message"]),
            Some("result") => self.resize(&message["modelUsage"]),
            Some("system") if message["subtype"] == "compact_boundary" => {
                let kept = message["compact_metadata"]["post_tokens"].as_u64();
                self.used_tokens = kept.unwrap_or(self.used_tokens);
            }
            _ => {}
        }
        let context = self.context().map(|context| Output::Used { context });
        let delay = self.delayed(message);
        let limits = limits_of(message).map(|limits| Output::Limited { limits });
        [context, delay, limits].into_iter().flatten().collect()
    }

    fn measure(&mut self, message: &Value) {
        let usage = &message["usage"];
        if !usage.is_object() || message["model"] == SYNTHETIC_MODEL {
            return;
        }
        self.model = text(&message["model"]);
        self.used_tokens = [
            "input_tokens",
            "cache_creation_input_tokens",
            "cache_read_input_tokens",
            "output_tokens",
        ]
        .iter()
        .filter_map(|field| usage[*field].as_u64())
        .sum();
    }

    fn resize(&mut self, models: &Value) {
        let window = models
            .as_object()
            .into_iter()
            .flatten()
            .find(|(name, _)| !self.model.is_empty() && name.starts_with(&self.model))
            .and_then(|(_, usage)| usage["contextWindow"].as_u64());
        self.window_tokens = window.unwrap_or(self.window_tokens);
    }

    fn context(&mut self) -> Option<ContextUsage> {
        let context = ContextUsage {
            used_tokens: self.used_tokens,
            window_tokens: self.window_tokens,
        };
        let is_news = 0 < context.window_tokens && self.told != Some(context);
        is_news.then(|| *self.told.insert(context))
    }

    fn delayed(&mut self, message: &Value) -> Option<Output> {
        let delay = match (message["type"].as_str(), message["subtype"].as_str()) {
            (Some("system"), Some("status")) if message["status"] == "compacting" => {
                Some(Delay::Compacting)
            }
            (Some("system"), Some("status")) if message["compact_result"].is_string() => None,
            (Some("system"), Some("api_retry")) => Some(Delay::Retrying {
                attempt: count(&message["attempt"]),
                limit: count(&message["max_retries"]),
            }),
            (Some("result"), _) => None,
            (Some("stream_event" | "assistant"), _)
                if matches!(self.delay, Some(Delay::Retrying { .. })) =>
            {
                None
            }
            _ => return None,
        };
        let is_news = self.delay != delay;
        self.delay = delay;
        is_news.then_some(Output::Delayed { delay })
    }
}

fn limits_of(message: &Value) -> Option<Vec<UsageLimit>> {
    if message["type"] != "rate_limit_event" {
        return None;
    }
    let info = &message["rate_limit_info"];
    let limits: Vec<UsageLimit> = WINDOWS
        .into_iter()
        .filter_map(|(name, window_mins)| {
            let window = &info["unifiedWindows"][name];
            let window = if window.is_object() {
                window
            } else if info["rateLimitType"] == name {
                info
            } else {
                return None;
            };
            Some(UsageLimit {
                window_mins,
                used_percent: percent(window["utilization"].as_f64()?),
                resets_at_ms: window["resetsAt"].as_u64().map(|secs| secs * 1000),
            })
        })
        .collect();
    (!limits.is_empty()).then_some(limits)
}

#[expect(
    clippy::cast_possible_truncation,
    clippy::cast_sign_loss,
    reason = "the share is clamped to 0 through 100 percent"
)]
fn percent(share: f64) -> u32 {
    (share * 100.0).round().clamp(0.0, 100.0) as u32
}

fn count(value: &Value) -> Option<u32> {
    value.as_u64().and_then(|count| u32::try_from(count).ok())
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn answer(tokens: u64) -> Value {
        json!({"type": "assistant", "message": {
            "model": "claude-opus", "usage": {"input_tokens": 2, "cache_read_input_tokens": tokens},
        }})
    }

    #[test]
    fn context_is_told_once_its_size_is_known() {
        let mut meter = Meter::default();
        assert_eq!(meter.read(&answer(98)), []);
        let result = json!({"type": "result", "modelUsage": {
            "claude-haiku": {"contextWindow": 5}, "claude-opus[1m]": {"contextWindow": 1000},
        }});
        let used = |used_tokens| Output::Used {
            context: ContextUsage {
                used_tokens,
                window_tokens: 1000,
            },
        };
        assert_eq!(meter.read(&result), [used(100)]);
        assert_eq!(meter.read(&result), []);
        assert_eq!(meter.read(&answer(198)), [used(200)]);
        let compacted = json!({"type": "system", "subtype": "compact_boundary", "compact_metadata": {"post_tokens": 20}});
        assert_eq!(meter.read(&compacted), [used(20)]);
    }

    #[test]
    fn delays_end_when_the_agent_goes_on() {
        let mut meter = Meter::default();
        let retry =
            json!({"type": "system", "subtype": "api_retry", "attempt": 2, "max_retries": 10});
        let retrying = Some(Delay::Retrying {
            attempt: Some(2),
            limit: Some(10),
        });
        assert_eq!(meter.read(&retry), [Output::Delayed { delay: retrying }]);
        assert_eq!(meter.read(&answer(1)), [Output::Delayed { delay: None }]);

        let compacting = json!({"type": "system", "subtype": "status", "status": "compacting"});
        let delay = Some(Delay::Compacting);
        assert_eq!(meter.read(&compacting), [Output::Delayed { delay }]);
        assert_eq!(meter.read(&answer(1)), []);
        let done = json!({"type": "system", "subtype": "status", "status": null, "compact_result": "success"});
        assert_eq!(meter.read(&done), [Output::Delayed { delay: None }]);
    }

    #[test]
    fn limits_are_read_from_every_window() {
        let event = json!({"type": "rate_limit_event", "rate_limit_info": {
            "rateLimitType": "five_hour", "utilization": 0.915, "resetsAt": 5,
            "unifiedWindows": {"seven_day": {"utilization": 0.15, "resetsAt": 7}},
        }});
        let limit = |window_mins, used_percent, resets_at_ms| UsageLimit {
            window_mins,
            used_percent,
            resets_at_ms: Some(resets_at_ms),
        };
        assert_eq!(
            limits_of(&event).unwrap(),
            [limit(300, 92, 5000), limit(10_080, 15, 7000)]
        );
    }
}
