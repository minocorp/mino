import type { Action, StepEntry } from "@mino/client";

import { countOf, sentenceCase, splitPath } from "../format";

export type StepGroup =
  | { kind: "step"; id: number; step: StepEntry }
  | { kind: "reads"; id: number; steps: StepEntry[] };

const DONE: Record<Action, string> = {
  run: "Ran",
  read: "Read",
  edit: "Edited",
  search: "Searched",
  browse: "Browsed",
  use: "Used",
};

const DOING: Record<Action, string> = {
  run: "Running",
  read: "Reading",
  edit: "Editing",
  search: "Searching",
  browse: "Browsing",
  use: "Using",
};

export function rowsOf(steps: readonly StepEntry[]): StepGroup[] {
  const rows: StepGroup[] = [];
  for (const step of steps) {
    const last = rows.at(-1);
    if (!isLooking(step)) {
      rows.push({ kind: "step", id: step.id, step });
    } else if (last?.kind === "reads") {
      last.steps.push(step);
    } else {
      rows.push({ kind: "reads", id: step.id, steps: [step] });
    }
  }
  return rows;
}

export function summaryOf(steps: readonly StepEntry[]): string {
  const targets = (action: Action) =>
    new Set(steps.filter((step) => step.action === action).map((step) => step.target)).size;
  const times = (action: Action) => steps.filter((step) => step.action === action).length;
  const parts = [
    targets("edit") > 0 && `edited ${countOf(targets("edit"), "file")}`,
    times("run") > 0 && `ran ${countOf(times("run"), "command")}`,
    targets("read") > 0 && `read ${countOf(targets("read"), "file")}`,
    times("search") > 0 && "searched code",
    times("browse") > 0 && "browsed the web",
    targets("use") > 0 && `used ${countOf(targets("use"), "tool")}`,
  ];
  return sentenceCase(parts.filter(Boolean).join(", "));
}

export function doneVerb(step: StepEntry): string {
  return DONE[step.action] ?? "Used";
}

export function shownTarget(step: StepEntry): string {
  const isFile = step.action === "edit" || step.action === "read";
  return isFile ? splitPath(step.target).name : step.target;
}

export function progressOf(step: StepEntry | null): string {
  return step ? `${DOING[step.action] ?? "Using"} ${shownTarget(step)}` : "Thinking";
}

export function lookedAt(steps: readonly StepEntry[]): string[] {
  return steps.map((step) => (step.action === "search" ? `Searched ${step.target}` : step.target));
}

function isLooking(step: StepEntry): boolean {
  return step.action === "read" || step.action === "search";
}
