import type { Action, FileChange, Step } from "@mino/proto";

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

export function stepWords(step: Step): { verb: string; target: string } {
  const isFile = step.action === "read" || step.action === "edit";
  return {
    verb: (step.status === "running" ? PRESENT : PAST)[step.action],
    target: isFile ? fileName(step.target) : step.target,
  };
}

export function progress(step: Step | undefined): string {
  if (!step) return "Thinking…";
  const { verb, target } = stepWords(step);
  return `${verb} ${target}`;
}

export function fileName(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

export function filesChanged(files: FileChange[]): string {
  return files.length === 1 ? "1 file changed" : `${files.length} files changed`;
}

export function elapsed(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return minutes > 0 ? `${minutes}m ${seconds % 60}s` : `${seconds}s`;
}
