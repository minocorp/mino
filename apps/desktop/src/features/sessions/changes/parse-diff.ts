import type { DiffLine } from "@mino/ui/components/diff";

const HUNK = /^@@ -\d+(?:,\d+)? \+(\d+)/;

export function parseDiff(diff: string): DiffLine[] {
  const lines: DiffLine[] = [];
  let next = 1;
  for (const line of diff.replace(/\n$/, "").split("\n")) {
    const hunk = HUNK.exec(line);
    const text = line.slice(1);
    if (hunk) {
      if (lines.length > 0) {
        lines.push({ kind: "gap", text: "" });
      }
      next = Number(hunk[1]);
    } else if (line.startsWith("+")) {
      lines.push({ kind: "added", text, number: next++ });
    } else if (line.startsWith("-")) {
      lines.push({ kind: "removed", text });
    } else if (line.startsWith(" ")) {
      lines.push({ kind: "context", text, number: next++ });
    }
  }
  return lines;
}
