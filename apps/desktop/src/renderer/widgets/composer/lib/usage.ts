import type { ContextUsage, UsageLimit } from "@mino/proto";

const NEAR_FULL_PERCENT = 90;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;
const LIMIT_NAMES: Record<number, string> = {
  300: "5-hour limit",
  10_080: "Weekly limit",
  43_200: "Monthly limit",
};
const TOKENS = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

export function limitName({ window_mins }: UsageLimit): string {
  return LIMIT_NAMES[window_mins] ?? "Usage limit";
}

export function isNearFull(percent: number): boolean {
  return percent >= NEAR_FULL_PERCENT;
}

export function currentLimits(limits: UsageLimit[], nowMs: number): UsageLimit[] {
  return limits
    .filter(({ resets_at_ms }) => resets_at_ms == null || resets_at_ms > nowMs)
    .sort((a, b) => a.window_mins - b.window_mins);
}

export function nearestLimit(limits: UsageLimit[]): UsageLimit | null {
  const near = limits.filter(({ used_percent }) => isNearFull(used_percent));
  return near.sort((a, b) => b.used_percent - a.used_percent)[0] ?? null;
}

export function contextPercent({ used_tokens, window_tokens }: ContextUsage): number {
  return Math.min(100, Math.round((used_tokens / window_tokens) * 100));
}

export function describeContext({ used_tokens, window_tokens }: ContextUsage): string {
  return `${TOKENS.format(used_tokens)} of ${TOKENS.format(window_tokens)} tokens`;
}

export function describeReset(resetsAtMs: number, nowMs: number): string {
  const resetsAt = new Date(resetsAtMs);
  const time = resetsAt.toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" });
  if (resetsAt.toDateString() === new Date(nowMs).toDateString()) return `Resets at ${time}`;
  if (resetsAtMs - nowMs < WEEK_MS - DAY_MS) {
    return `Resets ${resetsAt.toLocaleDateString("en", { weekday: "short" })} at ${time}`;
  }
  return `Resets ${resetsAt.toLocaleDateString("en", { month: "short", day: "numeric" })}`;
}
