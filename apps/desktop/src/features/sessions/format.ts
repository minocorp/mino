const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

const EFFORT_NAMES: Record<string, string> = {
  xhigh: "Extra high",
};

export function ageOf(sinceMs: number, nowMs: number): string {
  const age = nowMs - sinceMs;
  if (age < MINUTE_MS) {
    return "now";
  }
  if (age < HOUR_MS) {
    return `${Math.floor(age / MINUTE_MS)}m`;
  }
  if (age < DAY_MS) {
    return `${Math.floor(age / HOUR_MS)}h`;
  }
  return `${Math.floor(age / DAY_MS)}d`;
}

export function durationOf(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 60) {
    return `${seconds}s`;
  }
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) {
    return `${minutes}m ${seconds % 60}s`;
  }
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export function countOf(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

export function sentenceCase(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function effortName(effort: string): string {
  return EFFORT_NAMES[effort] ?? sentenceCase(effort);
}

export function splitPath(path: string): { folder: string; name: string } {
  const clean = path.replace(/[\\/]+$/, "");
  const cut = Math.max(clean.lastIndexOf("/"), clean.lastIndexOf("\\"));
  return { folder: clean.slice(0, Math.max(cut, 0)), name: clean.slice(cut + 1) };
}

export function messageOf(error: unknown): string {
  return sentenceCase(error instanceof Error ? error.message : String(error));
}
