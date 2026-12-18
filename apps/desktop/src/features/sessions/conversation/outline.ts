import type {
  Entry,
  FileChange,
  MessageEntry,
  QuestionEntry,
  StepEntry,
  TextEntry,
  Transcript,
  Turn,
} from "@mino/client";

import { durationOf } from "../format";

import { summaryOf } from "./steps";

export type WorkBlock =
  | { kind: "text"; id: number; text: string }
  | { kind: "steps"; id: number; steps: StepEntry[] };

export type Piece =
  | WorkBlock
  | { kind: "message"; id: number; entry: MessageEntry; opensTurn: boolean }
  | { kind: "answer"; id: number; text: string }
  | { kind: "work"; id: number; label: string; blocks: WorkBlock[] }
  | { kind: "stopped"; id: number };

export type OutlinedTurn = {
  id: number;
  size: number;
  pieces: Piece[];
  waiting: MessageEntry[];
  running: StepEntry | null;
  answer: string;
  failure: string | null;
  isOver: boolean;
  changes: readonly FileChange[];
};

type Section = {
  opening: MessageEntry | QuestionEntry | null;
  work: (TextEntry | StepEntry)[];
};

type Outlined = {
  entries: Entry[];
  turn: Turn | undefined;
  outlined: OutlinedTurn;
};

export type Outliner = (transcript: Transcript) => OutlinedTurn[];

export function createOutliner(): Outliner {
  let known = new Map<number, Outlined>();
  return (transcript) => {
    const turns = new Map(transcript.turns.map((turn) => [turn.id, turn]));
    const next = new Map<number, Outlined>();
    for (const [id, entries] of groupedByTurn(transcript.entries)) {
      const turn = turns.get(id);
      const cached = known.get(id);
      const isSame = cached !== undefined && cached.turn === turn && isSameList(cached.entries, entries);
      next.set(id, { entries, turn, outlined: isSame ? cached.outlined : outlineTurn(id, entries, turn) });
    }
    known = next;
    return [...next.values()].map(({ outlined }) => outlined);
  };
}

export function outline(transcript: Transcript): OutlinedTurn[] {
  return createOutliner()(transcript);
}

export function undoCounts(turns: readonly OutlinedTurn[]): ReadonlyMap<number, number> {
  const paths = new Set<string>();
  const counts = new Map<number, number>();
  for (const turn of turns.toReversed()) {
    for (const change of turn.changes) {
      paths.add(change.path);
    }
    counts.set(turn.id, paths.size);
  }
  return counts;
}

function groupedByTurn(entries: readonly Entry[]): Map<number, Entry[]> {
  const grouped = new Map<number, Entry[]>();
  for (const entry of entries) {
    const known = grouped.get(entry.turn);
    if (known) {
      known.push(entry);
    } else {
      grouped.set(entry.turn, [entry]);
    }
  }
  return grouped;
}

function isSameList(before: readonly Entry[], after: readonly Entry[]): boolean {
  return before.length === after.length && before.every((entry, index) => entry === after[index]);
}

function outlineTurn(id: number, entries: Entry[], turn: Turn | undefined): OutlinedTurn {
  const waiting = entries.filter(isWaiting);
  const sections = sectionsOf(entries.filter((entry) => !isWaiting(entry)));
  const last = sections.at(-1);
  const outcome = turn?.end?.outcome;
  return {
    id,
    size: entries.length,
    waiting,
    pieces: sections.flatMap((section, index) => [
      ...openingPieces(section.opening, index === 0),
      ...(section === last ? lastPieces(section.work, turn) : foldedPieces(section.work)),
    ]),
    running: last?.work.filter(isRunning).at(-1) ?? null,
    answer: textAfterWork(last?.work ?? []),
    failure: outcome?.kind === "failed" ? outcome.message : null,
    isOver: outcome !== undefined,
    changes: turn?.changes ?? [],
  };
}

function sectionsOf(entries: Entry[]): Section[] {
  const sections: Section[] = [];
  for (const entry of entries) {
    if (entry.kind === "message" || entry.kind === "question") {
      sections.push({ opening: entry, work: [] });
      continue;
    }
    const current = sections.at(-1);
    if (current) {
      current.work.push(entry);
    } else {
      sections.push({ opening: null, work: [entry] });
    }
  }
  return sections;
}

function openingPieces(opening: Section["opening"], opensTurn: boolean): Piece[] {
  if (!opening) {
    return [];
  }
  if (opening.kind === "message") {
    return [{ kind: "message", id: opening.id, entry: opening, opensTurn }];
  }
  if (opening.is_open) {
    return [];
  }
  return opening.questions.flatMap((question, index) => {
    const id = opening.id + index / opening.questions.length;
    const answer = opening.answers?.[index];
    const asked: Piece = { kind: "text", id, text: question.text };
    return answer ? [asked, { kind: "answer", id, text: answer }] : [asked];
  });
}

function lastPieces(work: Section["work"], turn: Turn | undefined): Piece[] {
  if (!turn?.end) {
    return blocksOf(work.filter((entry) => !isRunning(entry)));
  }
  const isStopped = turn.end.outcome.kind === "stopped";
  const label = isStopped ? "Stopped" : `Worked for ${durationOf(turn.end.at_ms - turn.started_at_ms)}`;
  const pieces = foldedPieces(work, label);
  const isFolded = pieces.some((piece) => piece.kind === "work");
  return isStopped && !isFolded ? [...pieces, { kind: "stopped", id: turn.id }] : pieces;
}

function foldedPieces(work: Section["work"], label?: string): Piece[] {
  const end = work.findLastIndex((entry) => entry.kind === "step") + 1;
  if (end === 0) {
    return blocksOf(work);
  }
  const folded = work.slice(0, end);
  const steps = folded.filter((entry) => entry.kind === "step");
  return [
    { kind: "work", id: folded[0].id, label: label ?? summaryOf(steps), blocks: blocksOf(folded) },
    ...blocksOf(work.slice(end)),
  ];
}

function blocksOf(work: Section["work"]): WorkBlock[] {
  const blocks: WorkBlock[] = [];
  for (const entry of work) {
    const last = blocks.at(-1);
    if (entry.kind === "text") {
      blocks.push({ kind: "text", id: entry.id, text: entry.text });
    } else if (last?.kind === "steps") {
      last.steps.push(entry);
    } else {
      blocks.push({ kind: "steps", id: entry.id, steps: [entry] });
    }
  }
  return blocks;
}

function textAfterWork(work: Section["work"]): string {
  const end = work.findLastIndex((entry) => entry.kind === "step") + 1;
  return work
    .slice(end)
    .flatMap((entry) => (entry.kind === "text" ? [entry.text] : []))
    .join("\n\n");
}

function isWaiting(entry: Entry): entry is MessageEntry {
  return entry.kind === "message" && !entry.is_read;
}

function isRunning(entry: Entry): entry is StepEntry {
  return entry.kind === "step" && entry.status === "running";
}
