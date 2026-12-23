import { diffWordsWithSpace } from "diff";

import type { DiffSpan, ParsedDiffLine } from "./types";

const MIN_SHARED = 0.4;

type Range = [start: number, end: number];

interface WordDiff {
  shared: number;
  removed: Range[];
  added: Range[];
}

function diffWords(before: string, after: string): WordDiff {
  const removed: Range[] = [];
  const added: Range[] = [];
  let oldAt = 0;
  let newAt = 0;
  let shared = 0;

  for (const part of diffWordsWithSpace(before, after)) {
    const { length } = part.value;
    if (part.removed) {
      removed.push([oldAt, oldAt + length]);
    } else if (part.added) {
      added.push([newAt, newAt + length]);
    } else {
      shared += part.value.trim().length;
    }
    if (!part.added) oldAt += length;
    if (!part.removed) newAt += length;
  }
  return { shared, removed, added };
}

function markChanged(spans: DiffSpan[], ranges: Range[]): DiffSpan[] {
  const edges = ranges.flat();
  let start = 0;
  return spans.flatMap((span) => {
    const spanStart = start;
    const spanEnd = start + span.text.length;
    start = spanEnd;
    const cuts = [spanStart, ...edges.filter((edge) => edge > spanStart && edge < spanEnd), spanEnd];
    return cuts.slice(0, -1).map((from, index) => ({
      ...span,
      text: span.text.slice(from - spanStart, cuts[index + 1] - spanStart),
      changed: ranges.some(([rangeStart, rangeEnd]) => from >= rangeStart && from < rangeEnd),
    }));
  });
}

export function markWordChanges(before: ParsedDiffLine, after: ParsedDiffLine): void {
  const { shared, removed, added } = diffWords(before.text, after.text);
  const longest = Math.max(before.text.trim().length, after.text.trim().length);
  if (shared < longest * MIN_SHARED) return;
  before.spans = markChanged(before.spans, removed);
  after.spans = markChanged(after.spans, added);
}
