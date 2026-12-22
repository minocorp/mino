import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import type { StepSummary, WorkLabel } from "@mino/client";
import type { Action, Step } from "@mino/proto";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function fileName(path: string): string {
  const parts = path.split("/");
  return parts[parts.length - 1] || path;
}

export function fileFolder(path: string): string {
  const idx = path.lastIndexOf("/");
  return idx >= 0 ? path.slice(0, idx) : "";
}

export function formatAge(updatedAtMs: number, nowMs = Date.now()): string {
  const minutes = Math.floor(Math.max(0, nowMs - updatedAtMs) / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

export function formatElapsed(durationMs: number): string {
  const totalSec = Math.max(0, Math.floor(durationMs / 1000));
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hours > 0) return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  if (mins > 0) return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
  return `${secs}s`;
}

const EFFORT_LABELS: Record<string, string> = {
  minimal: "Minimal",
  low: "Low",
  medium: "Medium",
  high: "High",
  xhigh: "Extra High",
  max: "Max",
};

export function effortDisplayName(effort: string): string {
  return EFFORT_LABELS[effort] ?? effort.charAt(0).toUpperCase() + effort.slice(1);
}

export function stepVerb(action: Action): string {
  switch (action) {
    case "run":
      return "Ran";
    case "read":
      return "Read";
    case "edit":
      return "Edited";
    case "search":
      return "Searched";
    case "browse":
      return "Browsed";
    case "use":
      return "Used";
  }
}

export function stepShownTarget(step: Step): string {
  if (step.action === "read" || step.action === "edit") {
    return fileName(step.target);
  }
  return step.target;
}

export function stepProgressText(step: Step | null | undefined): string {
  if (!step) return "Thinking…";
  const target = stepShownTarget(step);
  switch (step.action) {
    case "run":
      return `Running ${target}`;
    case "read":
      return `Reading ${target}`;
    case "edit":
      return `Editing ${target}`;
    case "search":
      return `Searching ${target}`;
    case "browse":
      return `Browsing ${target}`;
    case "use":
      return `Using ${target}`;
  }
}

function joinList(parts: string[]): string {
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return `${parts[0]} and ${parts[1]}`;
  return `${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1]}`;
}

export function describeStepSummary(summary: StepSummary): string {
  const parts: string[] = [];
  if (summary.edited > 0) parts.push(`edited ${summary.edited} ${summary.edited === 1 ? "file" : "files"}`);
  if (summary.ran > 0) parts.push(`ran ${summary.ran} ${summary.ran === 1 ? "command" : "commands"}`);
  if (summary.read > 0) parts.push(`read ${summary.read} ${summary.read === 1 ? "file" : "files"}`);
  if (summary.searched > 0) parts.push("searched");
  if (summary.browsed > 0) parts.push("browsed");
  if (summary.used > 0) parts.push(`used ${summary.used} ${summary.used === 1 ? "tool" : "tools"}`);
  const joined = joinList(parts);
  return joined ? joined.charAt(0).toUpperCase() + joined.slice(1) : "Worked";
}

export function describeSteps(steps: Step[]): string {
  const uniqueTargets = (action: Action) =>
    new Set(steps.filter((s) => s.action === action).map((s) => s.target)).size;
  const countAction = (action: Action) => steps.filter((s) => s.action === action).length;
  return describeStepSummary({
    edited: uniqueTargets("edit"),
    ran: countAction("run"),
    read: uniqueTargets("read"),
    searched: countAction("search"),
    browsed: countAction("browse"),
    used: uniqueTargets("use"),
  });
}

export function describeLooked(steps: Array<{ step: Step }>): string {
  const reads = new Set(steps.filter((s) => s.step.action === "read").map((s) => s.step.target)).size;
  const searches = steps.filter((s) => s.step.action === "search").length;
  return describeStepSummary({
    edited: 0,
    ran: 0,
    read: reads,
    searched: searches,
    browsed: 0,
    used: 0,
  });
}

export function formatWorkLabel(label: WorkLabel): string {
  if (label.kind === "stopped") return "Stopped";
  if (label.kind === "worked") return `Worked for ${formatElapsed(label.durationMs)}`;
  return describeStepSummary(label.summary);
}
