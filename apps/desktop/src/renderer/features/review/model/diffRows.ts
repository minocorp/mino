import type { DiffViewMode } from "@mino/state";

import type { ParsedDiffLine, ParsedFileDiff, SplitDiffRow } from "@/shared/lib/render/types";

export interface CommentAnchor {
  file: string;
  line: number;
  side: "old" | "new";
}

export type DiffRow = { id: string; file: ParsedFileDiff } & (
  | { kind: "file"; isOpen: boolean }
  | { kind: "gap" }
  | { kind: "unified"; line: ParsedDiffLine }
  | { kind: "split"; pair: SplitDiffRow }
  | { kind: "comment"; anchor: CommentAnchor }
);

export function anchorOf(file: ParsedFileDiff, line: ParsedDiffLine | null): CommentAnchor | null {
  if (!line || line.kind === "hunk") return null;
  if (line.newLine !== null) return { file: file.path, line: line.newLine, side: "new" };
  return line.oldLine === null ? null : { file: file.path, line: line.oldLine, side: "old" };
}

function isSameAnchor(a: CommentAnchor | null, b: CommentAnchor | null): boolean {
  return a !== null && b !== null && a.file === b.file && a.line === b.line && a.side === b.side;
}

function unifiedRows(file: ParsedFileDiff, draft: CommentAnchor | null): DiffRow[] {
  return file.unified.flatMap((line, index): DiffRow[] => {
    const id = `${file.path}:unified:${index}`;
    if (line.kind === "hunk") return index === 0 ? [] : [{ id, file, kind: "gap" }];
    const row: DiffRow = { id, file, kind: "unified", line };
    return draft && isSameAnchor(draft, anchorOf(file, line)) ? [row, commentRow(file, draft)] : [row];
  });
}

function splitRows(file: ParsedFileDiff, draft: CommentAnchor | null): DiffRow[] {
  return file.split.flatMap((pair, index): DiffRow[] => {
    const id = `${file.path}:split:${index}`;
    if (pair.left?.kind === "hunk" || pair.right?.kind === "hunk") {
      return index === 0 ? [] : [{ id, file, kind: "gap" }];
    }
    const row: DiffRow = { id, file, kind: "split", pair };
    const isDraftHere = [pair.left, pair.right].some((line) => isSameAnchor(draft, anchorOf(file, line)));
    return draft && isDraftHere ? [row, commentRow(file, draft)] : [row];
  });
}

function commentRow(file: ParsedFileDiff, anchor: CommentAnchor): DiffRow {
  return { id: `${file.path}:comment`, file, kind: "comment", anchor };
}

export function buildDiffRows(
  files: ParsedFileDiff[],
  { mode, isOpen, draft }: { mode: DiffViewMode; isOpen: (path: string) => boolean; draft: CommentAnchor | null },
): DiffRow[] {
  const toRows = mode === "unified" ? unifiedRows : splitRows;
  return files.flatMap((file): DiffRow[] => {
    const isFileOpen = isOpen(file.path);
    const header: DiffRow = { id: `${file.path}:file`, file, kind: "file", isOpen: isFileOpen };
    return isFileOpen ? [header, ...toRows(file, draft)] : [header];
  });
}
