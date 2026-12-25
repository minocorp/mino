use std::time::{Duration, Instant};

use serde_json::Value;
use tokio::sync::mpsc;

use mino_proto::UsageLimit;

use crate::daemon::agent::{Output, items};
use crate::daemon::shell;

const FIVE_HOURS_MINS: u32 = 5 * 60;
const SEVEN_DAYS_MINS: u32 = 7 * 24 * 60;
const REFRESH_MIN_INTERVAL: Duration = Duration::from_secs(60);
const FETCH_TIMEOUT: Duration = Duration::from_secs(10);

pub fn spawn_refresher(outputs: mpsc::UnboundedSender<Output>) -> mpsc::UnboundedSender<String> {
    let (tx, mut rx) = mpsc::unbounded_channel::<String>();
    tokio::spawn(async move {
        let mut last_checked: Option<(Instant, bool)> = None;
        while let Some(mut model) = rx.recv().await {
            while let Ok(newer) = rx.try_recv() {
                model = newer;
            }
            let is_third_party = is_third_party_model(&model);
            if should_skip_refresh(last_checked, is_third_party, Instant::now()) {
                continue;
            }
            last_checked = Some((Instant::now(), is_third_party));
            if let Some(limits) = fetch_limits(&model).await
                && !limits.is_empty()
                && outputs.send(Output::Limited { limits }).is_err()
            {
                break;
            }
        }
    });
    tx
}

fn should_skip_refresh(
    last_checked: Option<(Instant, bool)>,
    is_third_party: bool,
    now: Instant,
) -> bool {
    last_checked.is_some_and(|(at, last_third_party)| {
        last_third_party == is_third_party
            && now.saturating_duration_since(at) < REFRESH_MIN_INTERVAL
    })
}

async fn fetch_limits(model: &str) -> Option<Vec<UsageLimit>> {
    let mut cmd = shell::command("agy").await.ok()?;
    cmd.args(["usage", "--json"]);
    let output = tokio::time::timeout(FETCH_TIMEOUT, cmd.output())
        .await
        .ok()?
        .ok()?;
    if !output.status.success() {
        return None;
    }
    let payload: Value = serde_json::from_slice(&output.stdout).ok()?;
    Some(parse_limits(&payload, model))
}

pub fn parse_limits(payload: &Value, model: &str) -> Vec<UsageLimit> {
    let groups: Vec<&Value> = items(&payload["command"]["data"]["groups"]).collect();
    if groups.is_empty() {
        return Vec::new();
    }
    let is_third_party = is_third_party_model(model);
    let group = groups
        .iter()
        .copied()
        .find(|group| group_matches(group, is_third_party))
        .unwrap_or(groups[0]);
    let mut limits: Vec<UsageLimit> = items(&group["buckets"]).filter_map(parse_bucket).collect();
    limits.sort_by_key(|limit| limit.window_mins);
    limits
}

fn is_third_party_model(model: &str) -> bool {
    let lower = model.to_ascii_lowercase();
    lower.starts_with("claude") || lower.starts_with("gpt")
}

fn group_matches(group: &Value, is_third_party: bool) -> bool {
    let name = group["name"]
        .as_str()
        .unwrap_or_default()
        .to_ascii_lowercase();
    if is_third_party {
        name.contains("claude") || name.contains("gpt")
    } else {
        name.contains("gemini")
    }
}

fn parse_bucket(bucket: &Value) -> Option<UsageLimit> {
    let window_mins = match bucket["window"].as_str()? {
        "5h" => FIVE_HOURS_MINS,
        "weekly" => SEVEN_DAYS_MINS,
        _ => return None,
    };
    let remaining = bucket["remaining_fraction"].as_f64()?;
    let resets_at_ms = bucket["reset_time"].as_str().and_then(parse_rfc3339_ms);
    Some(UsageLimit {
        window_mins,
        used_percent: used_percent(remaining),
        resets_at_ms,
    })
}

#[expect(
    clippy::cast_possible_truncation,
    clippy::cast_sign_loss,
    reason = "used percentage is clamped to 0 through 100"
)]
fn used_percent(remaining_fraction: f64) -> u32 {
    ((1.0 - remaining_fraction) * 100.0)
        .round()
        .clamp(0.0, 100.0) as u32
}

fn parse_rfc3339_ms(input: &str) -> Option<u64> {
    let (date, rest) = input.split_once('T')?;
    let mut date_parts = date.split('-');
    let year: i64 = date_parts.next()?.parse().ok()?;
    let month: u32 = date_parts.next()?.parse().ok()?;
    let day: u32 = date_parts.next()?.parse().ok()?;
    if month == 0 || month > 12 || day == 0 || day > 31 {
        return None;
    }
    let (time_part, offset_secs) = split_timezone(rest)?;
    let time_core = time_part.split('.').next()?;
    let mut time_parts = time_core.split(':');
    let hour: i64 = time_parts.next()?.parse().ok()?;
    let minute: i64 = time_parts.next()?.parse().ok()?;
    let second: i64 = time_parts.next()?.parse().ok()?;
    if hour > 23 || minute > 59 || second > 60 {
        return None;
    }
    let days = days_from_civil(year, month, day);
    let secs = days * 86_400 + hour * 3_600 + minute * 60 + second - offset_secs;
    u64::try_from(secs).ok()?.checked_mul(1_000)
}

fn split_timezone(rest: &str) -> Option<(&str, i64)> {
    if let Some(time) = rest.strip_suffix('Z').or_else(|| rest.strip_suffix('z')) {
        return Some((time, 0));
    }
    let pos = rest.rfind(['+', '-'])?;
    let (time, tz) = rest.split_at(pos);
    let sign = if tz.starts_with('+') { 1 } else { -1 };
    let (hours, minutes) = tz[1..].split_once(':')?;
    let hours: i64 = hours.parse().ok()?;
    let minutes: i64 = minutes.parse().ok()?;
    Some((time, sign * (hours * 3_600 + minutes * 60)))
}

fn days_from_civil(year: i64, month: u32, day: u32) -> i64 {
    let month = i64::from(month);
    let day = i64::from(day);
    let adjusted_year = year - i64::from(month <= 2);
    let era = adjusted_year.div_euclid(400);
    let yoe = adjusted_year.rem_euclid(400);
    let doy = (153 * (month + if month > 2 { -3 } else { 9 }) + 2) / 5 + day - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn sample_payload() -> Value {
        json!({
            "status": "SUCCESS",
            "command": {
                "name": "usage",
                "data": {
                    "groups": [
                        {
                            "name": "Gemini Models",
                            "buckets": [
                                {
                                    "id": "gemini-weekly",
                                    "window": "weekly",
                                    "remaining_fraction": 0.9828,
                                    "reset_time": "2026-12-28T08:12:31Z",
                                },
                                {
                                    "id": "gemini-5h",
                                    "window": "5h",
                                    "remaining_fraction": 0.9613,
                                    "reset_time": "2026-12-25T15:10:42Z",
                                },
                            ],
                        },
                        {
                            "name": "Claude and GPT models",
                            "buckets": [
                                {
                                    "id": "3p-weekly",
                                    "window": "weekly",
                                    "remaining_fraction": 0.4,
                                },
                                {
                                    "id": "3p-5h",
                                    "window": "5h",
                                    "remaining_fraction": 0.75,
                                },
                            ],
                        },
                    ],
                },
            },
        })
    }

    #[test]
    fn gemini_models_read_the_gemini_quota_group_sorted_by_window() {
        let limits = parse_limits(&sample_payload(), "gemini-4-neon");
        assert_eq!(limits.len(), 2);
        assert_eq!(limits[0].window_mins, FIVE_HOURS_MINS);
        assert_eq!(limits[0].used_percent, 4);
        assert_eq!(limits[0].resets_at_ms, Some(1_798_211_442_000));
        assert_eq!(limits[1].window_mins, SEVEN_DAYS_MINS);
        assert_eq!(limits[1].used_percent, 2);
        assert_eq!(limits[1].resets_at_ms, Some(1_798_445_551_000));
    }

    #[test]
    fn third_party_models_read_the_claude_and_gpt_group() {
        let limits = parse_limits(&sample_payload(), "claude-opus-5-5");
        assert_eq!(limits.len(), 2);
        assert_eq!(limits[0].window_mins, FIVE_HOURS_MINS);
        assert_eq!(limits[0].used_percent, 25);
        assert_eq!(limits[0].resets_at_ms, None);
        assert_eq!(limits[1].window_mins, SEVEN_DAYS_MINS);
        assert_eq!(limits[1].used_percent, 60);
    }

    #[test]
    fn rfc3339_timestamps_with_offsets_parse_to_unix_ms() {
        assert_eq!(parse_rfc3339_ms("1970-01-01T00:00:00Z"), Some(0));
        assert_eq!(parse_rfc3339_ms("1970-01-01T09:00:00+09:00"), Some(0));
    }

    #[test]
    fn switching_quota_groups_bypasses_the_refresh_cooldown() {
        let start = Instant::now();
        let soon = start + Duration::from_secs(5);
        let later = start + REFRESH_MIN_INTERVAL;
        assert!(!should_skip_refresh(None, false, start));
        assert!(should_skip_refresh(Some((start, false)), false, soon));
        assert!(!should_skip_refresh(Some((start, false)), true, soon));
        assert!(!should_skip_refresh(Some((start, true)), false, soon));
        assert!(!should_skip_refresh(Some((start, false)), false, later));
    }
}
