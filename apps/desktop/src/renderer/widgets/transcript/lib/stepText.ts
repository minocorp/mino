import type { StepSummary, WorkLabel } from "@mino/client";
import type { Action, Activity, Step } from "@mino/proto";

import { formatCount, formatElapsed } from "@/shared/lib/format";
import { fileName } from "@/shared/lib/path";

const PAST: Record<Action, string> = {
  run: "Ran",
  read: "Read",
  edit: "Edited",
  search: "Searched",
  browse: "Browsed",
  use: "Used",
};

const PRESENT: Record<Action, string> = {
  run: "Running",
  read: "Reading",
  edit: "Editing",
  search: "Searching",
  browse: "Browsing",
  use: "Using",
};

const LIST_FORMAT = new Intl.ListFormat("en", { type: "conjunction" });

export function stepVerb(action: Action): string {
  return PAST[action];
}

export function stepTarget({ action, target }: Activity): string {
  return action === "read" || action === "edit" ? fileName(target) : target;
}

export function describeProgress(step: Step | null): string {
  if (!step) return "Thinking…";
  return step.subagent ? `Running agent: ${step.target}` : describeActivity(step);
}

export function describeActivity(activity: Activity): string {
  return `${PRESENT[activity.action]} ${stepTarget(activity)}`;
}

function describeSummary({ edited, ran, read, searched, browsed, used, delegated }: StepSummary): string {
  const parts = [
    edited > 0 && `edited ${formatCount(edited, "file")}`,
    ran > 0 && `ran ${formatCount(ran, "command")}`,
    read > 0 && `read ${formatCount(read, "file")}`,
    searched > 0 && "searched",
    browsed > 0 && "browsed",
    used > 0 && `used ${formatCount(used, "tool")}`,
    delegated > 0 && `ran ${formatCount(delegated, "agent")}`,
  ].filter((part) => part !== false);
  const text = LIST_FORMAT.format(parts) || "worked";
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function describeSteps(steps: Step[]): string {
  const targets = (action: Action) => steps.filter((step) => step.action === action).map((step) => step.target);
  const distinct = (action: Action) => new Set(targets(action)).size;
  return describeSummary({
    edited: distinct("edit"),
    ran: targets("run").length,
    read: distinct("read"),
    searched: targets("search").length,
    browsed: targets("browse").length,
    used: distinct("use"),
    delegated: 0,
  });
}

export function describeWork(label: WorkLabel): string {
  switch (label.kind) {
    case "stopped":
      return "Stopped";
    case "worked":
      return `Worked for ${formatElapsed(label.durationMs)}`;
    case "summary":
      return describeSummary(label.summary);
  }
}
