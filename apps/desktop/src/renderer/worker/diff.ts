import type { FileDiff } from "@mino/proto";
import type { Highlighter } from "shiki";

import { ensureLang, getHighlighter, HIGHLIGHT_THEME, langFromPath } from "./highlighter";
import type { CodeSpan, ParsedDiffLine, ParsedFileDiff, SplitDiffRow } from "./types";
import { markWordChanges } from "./wordDiff";

export async function parseFileDiffs(files: FileDiff[]): Promise<ParsedFileDiff[]> {
  const hl = await getHighlighter();
  const results: ParsedFileDiff[] = [];

  for (const file of files) {
    const lang = await ensureLang(hl, langFromPath(file.path));
    const unified = parseUnified(file.diff, hl, lang);
    const split = buildSplitRows(unified);
    results.push({
      path: file.path,
      added: file.added,
      removed: file.removed,
      lang,
      unified,
      split,
    });
  }
  return results;
}

function parseUnified(patch: string, hl: Highlighter, lang: string): ParsedDiffLine[] {
  const rawLines = patch.split("\n");
  const lines: ParsedDiffLine[] = [];
  let oldLn = 0;
  let newLn = 0;

  for (const raw of rawLines) {
    if (
      raw.startsWith("diff --git") ||
      raw.startsWith("index ") ||
      raw.startsWith("--- ") ||
      raw.startsWith("+++ ") ||
      raw.startsWith("\\ No newline")
    ) {
      continue;
    }
    if (raw.startsWith("@@")) {
      const m = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(raw);
      if (m) {
        oldLn = Number(m[1]);
        newLn = Number(m[2]);
      }
      lines.push({
        kind: "hunk",
        oldLine: null,
        newLine: null,
        text: raw,
        spans: [{ text: raw }],
      });
      continue;
    }
    if (raw.startsWith("+")) {
      const text = raw.slice(1);
      lines.push({
        kind: "add",
        oldLine: null,
        newLine: newLn++,
        text,
        spans: highlightLine(hl, lang, text),
      });
    } else if (raw.startsWith("-")) {
      const text = raw.slice(1);
      lines.push({
        kind: "del",
        oldLine: oldLn++,
        newLine: null,
        text,
        spans: highlightLine(hl, lang, text),
      });
    } else if (raw.startsWith(" ") || raw === "") {
      if (raw === "" && lines.length === 0) continue;
      const text = raw.startsWith(" ") ? raw.slice(1) : raw;
      lines.push({
        kind: "context",
        oldLine: oldLn++,
        newLine: newLn++,
        text,
        spans: highlightLine(hl, lang, text),
      });
    }
  }

  annotateWordDiffs(lines);
  return lines;
}

function highlightLine(hl: Highlighter, lang: string, text: string): CodeSpan[] {
  if (!text || lang === "text") return [{ text }];
  try {
    const tokens = hl.codeToTokensBase(text, { lang: lang as never, theme: HIGHLIGHT_THEME as never })[0] ?? [];
    if (tokens.length === 0) return [{ text }];
    return tokens.map((t) => ({ text: t.content, color: t.color }));
  } catch {
    return [{ text }];
  }
}

function annotateWordDiffs(lines: ParsedDiffLine[]): void {
  let i = 0;
  while (i < lines.length) {
    if (lines[i].kind !== "del") {
      i++;
      continue;
    }
    const delStart = i;
    while (i < lines.length && lines[i].kind === "del") i++;
    const addStart = i;
    while (i < lines.length && lines[i].kind === "add") i++;
    const pairs = Math.min(addStart - delStart, i - addStart);
    for (let k = 0; k < pairs; k++) {
      markWordChanges(lines[delStart + k], lines[addStart + k]);
    }
  }
}

function buildSplitRows(unified: ParsedDiffLine[]): SplitDiffRow[] {
  const rows: SplitDiffRow[] = [];
  let i = 0;
  while (i < unified.length) {
    const line = unified[i];
    if (line.kind === "hunk" || line.kind === "context") {
      rows.push({ left: line, right: line });
      i++;
      continue;
    }
    const dels: ParsedDiffLine[] = [];
    while (i < unified.length && unified[i].kind === "del") {
      dels.push(unified[i++]);
    }
    const adds: ParsedDiffLine[] = [];
    while (i < unified.length && unified[i].kind === "add") {
      adds.push(unified[i++]);
    }
    const count = Math.max(dels.length, adds.length);
    for (let k = 0; k < count; k++) {
      rows.push({ left: dels[k] ?? null, right: adds[k] ?? null });
    }
  }
  return rows;
}
