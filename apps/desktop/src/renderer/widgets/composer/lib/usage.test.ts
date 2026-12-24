import { expect, test } from "bun:test";
import type { UsageLimit } from "@mino/proto";

import { contextPercent, currentLimits, describeContext, describeReset, limitName, nearestLimit } from "./usage";

const limit = (window_mins: number, used_percent: number, resets_at_ms: number | null = null): UsageLimit => ({
  window_mins,
  used_percent,
  resets_at_ms,
});

test("limits are named by their length", () => {
  expect([300, 10_080, 43_200, 60].map((mins) => limitName(limit(mins, 0)))).toEqual([
    "5-hour limit",
    "Weekly limit",
    "Monthly limit",
    "Usage limit",
  ]);
});

test("a limit that has reset is no longer shown", () => {
  const limits = [limit(10_080, 20, 500), limit(300, 95, 99)];
  expect(currentLimits(limits, 100)).toEqual([limit(10_080, 20, 500)]);
});

test("only the fullest limit warns", () => {
  expect(nearestLimit([limit(300, 89)])).toBeNull();
  expect(nearestLimit([limit(300, 91), limit(10_080, 97)])).toEqual(limit(10_080, 97));
});

test("context is told in tokens and percent", () => {
  const context = { used_tokens: 82_400, window_tokens: 200_000 };
  expect(contextPercent(context)).toBe(41);
  expect(describeContext(context)).toBe("82.4K of 200K tokens");
});

test("resets are told by time, weekday, or date", () => {
  const now = new Date(2026, 0, 5, 9).getTime();
  expect(describeReset(new Date(2026, 0, 5, 15, 40).getTime(), now)).toMatch(/^Resets at 3:40\sPM$/);
  expect(describeReset(new Date(2026, 0, 7, 9).getTime(), now)).toMatch(/^Resets Wed at 9:00\sAM$/);
  expect(describeReset(new Date(2026, 0, 20, 9).getTime(), now)).toBe("Resets Jan 20");
});
