import type {
  Action,
  Draft,
  EndedTask,
  Entry,
  FileChange,
  Question,
  ShownImage,
  Step,
  Turn,
} from "@mino/proto";

import type { ChangedTurns, TranscriptState } from "./transcript";

export interface StepRow {
  id: number;
  step: Step;
}

export type StepGroup =
  | { kind: "single"; step: StepRow }
  | { kind: "looked"; id: number; steps: StepRow[] };

export type WorkBlock =
  | { kind: "text"; id: number; text: string }
  | { kind: "steps"; id: number; groups: StepGroup[] }
  | { kind: "agents"; id: number; steps: StepRow[] };

export interface StepSummary {
  edited: number;
  ran: number;
  read: number;
  searched: number;
  browsed: number;
  used: number;
  delegated: number;
}

export type WorkLabel =
  | { kind: "summary"; summary: StepSummary }
  | { kind: "worked"; durationMs: number }
  | { kind: "stopped" };

export interface UserMessage {
  id: number;
  draft: Draft;
}

export interface AnsweredQuestion {
  question: string;
  answer: string | null;
}

export interface OpenQuestion {
  entry: number;
  questions: Question[];
}

export type Ending =
  | { kind: "done"; durationMs: number }
  | { kind: "stopped" }
  | { kind: "failed"; message: string };

export type OutlineRow =
  | { kind: "message"; message: UserMessage; opensTurn: boolean }
  | { kind: "text"; id: number; text: string }
  | { kind: "steps"; id: number; groups: StepGroup[] }
  | { kind: "agents"; id: number; steps: StepRow[] }
  | { kind: "images"; id: number; images: ShownImage[] }
  | { kind: "asked"; id: number; answered: AnsweredQuestion[] }
  | { kind: "work"; id: number; label: WorkLabel; blocks: WorkBlock[] };

export interface TurnOutline {
  id: number;
  startedAtMs: number;
  wokenBy: EndedTask | null;
  rows: OutlineRow[];
  waiting: UserMessage[];
  running: StepRow | null;
  question: OpenQuestion | null;
  ending: Ending | null;
  showsStopped: boolean;
  changes: FileChange[];
}

export interface OutlineChange {
  turns: TurnOutline[];
  removed: number[];
}

export class OutlineBuilder {
  private readonly turns = new Map<number, TurnOutline>();

  update(transcript: TranscriptState, changed: ChangedTurns): OutlineChange {
    const idSet = new Set<number>();
    if (changed.kind === "all") {
      for (const entry of transcript.entries) idSet.add(entry.turn);
      for (const id of this.turns.keys()) idSet.add(id);
      for (const turn of transcript.turns) if (turn.woken_by) idSet.add(turn.id);
    } else {
      for (const id of changed.ids) idSet.add(id);
    }
    const ids = [...idSet].sort((a, b) => a - b);
    const result: OutlineChange = { turns: [], removed: [] };

    for (const id of ids) {
      const entries = transcript.entries.filter((e) => e.turn === id);
      const turn = transcript.turns.find((t) => t.id === id) ?? null;
      if (entries.length === 0 && !turn?.woken_by) {
        if (this.turns.delete(id)) {
          result.removed.push(id);
        }
        continue;
      }
      const outlined = outlineTurn(id, entries, turn);
      this.turns.set(id, outlined);
      result.turns.push(outlined);
    }
    return result;
  }

  allTurns(): TurnOutline[] {
    return [...this.turns.values()].sort((a, b) => a.id - b.id);
  }

  clear(): void {
    this.turns.clear();
  }
}

export function summarizeSteps(steps: Step[]): StepSummary {
  const summary: StepSummary = { edited: 0, ran: 0, read: 0, searched: 0, browsed: 0, used: 0, delegated: 0 };
  const seen = new Set<string>();
  for (const step of steps) {
    if (step.subagent) {
      summary.delegated += 1;
      continue;
    }
    const key = `${step.action}:${step.target}`;
    const isNew = !seen.has(key);
    seen.add(key);
    switch (step.action) {
      case "edit":
        if (isNew) summary.edited += 1;
        break;
      case "read":
        if (isNew) summary.read += 1;
        break;
      case "use":
        if (isNew) summary.used += 1;
        break;
      case "run":
        summary.ran += 1;
        break;
      case "search":
        summary.searched += 1;
        break;
      case "browse":
        summary.browsed += 1;
        break;
    }
  }
  return summary;
}

function outlineTurn(id: number, entries: Entry[], turn: Turn | null): TurnOutline {
  const waiting: UserMessage[] = [];
  const rest: Entry[] = [];
  for (const entry of entries) {
    if (entry.kind === "message" && !entry.is_read) {
      waiting.push({ id: entry.id, draft: { text: entry.text, attachments: entry.attachments ?? [] } });
    } else {
      rest.push(entry);
    }
  }

  const sections: Array<{ opening: Entry | null; work: Entry[] }> = [];
  for (const entry of rest) {
    const opens = entry.kind === "message" || entry.kind === "question";
    const last = sections[sections.length - 1];
    if (last && !opens) {
      last.work.push(entry);
    } else if (opens) {
      sections.push({ opening: entry, work: [] });
    } else {
      sections.push({ opening: null, work: [entry] });
    }
  }

  const rows: OutlineRow[] = [];
  const lastIdx = sections.length - 1;
  sections.forEach((section, index) => {
    rows.push(...openingRows(section.opening, index === 0));
    if (index === lastIdx) {
      rows.push(...lastRows(section.work, turn));
    } else {
      rows.push(...foldedRows(section.work, null));
    }
  });

  const ending = endingOf(turn);
  const hasWork = rows.some((r) => r.kind === "work");
  const lastSection = sections[lastIdx];

  return {
    id,
    startedAtMs: turn?.started_at_ms ?? 0,
    wokenBy: turn?.woken_by ?? null,
    rows,
    waiting,
    running: (lastSection && runningOf(lastSection.work, isRunningStep)) ?? runningOf(rest, isRunningAgent),
    question: openQuestionOf(entries),
    ending,
    showsStopped: ending?.kind === "stopped" && !hasWork,
    changes: turn?.changes ?? [],
  };
}

function openingRows(opening: Entry | null, opensTurn: boolean): OutlineRow[] {
  if (!opening) return [];
  if (opening.kind === "message") {
    return [
      {
        kind: "message",
        message: {
          id: opening.id,
          draft: { text: opening.text, attachments: opening.attachments ?? [] },
        },
        opensTurn,
      },
    ];
  }
  if (opening.kind === "question" && !opening.is_open) {
    const answers = opening.answers ?? [];
    return [
      {
        kind: "asked",
        id: opening.id,
        answered: opening.questions.map((q, idx) => ({
          question: q.text,
          answer: answers[idx] && answers[idx].length > 0 ? answers[idx] : null,
        })),
      },
    ];
  }
  return [];
}

function lastRows(work: Entry[], turn: Turn | null): OutlineRow[] {
  const end = turn?.end;
  if (!end) {
    const settled = work.filter((entry) => !isRunningStep(entry));
    return rowsOf(settled);
  }
  const label: WorkLabel =
    end.outcome.kind === "stopped"
      ? { kind: "stopped" }
      : { kind: "worked", durationMs: Math.max(0, end.at_ms - (turn?.started_at_ms ?? end.at_ms)) };
  return foldedRows(work, label);
}

function foldedRows(section: Entry[], explicitLabel: WorkLabel | null): OutlineRow[] {
  const work = section.filter((entry) => !isRunningAgent(entry));
  const active = rowsOf(section.filter(isRunningAgent));
  let lastStep = -1;
  for (let i = work.length - 1; i >= 0; i--) {
    if (work[i].kind === "step") {
      lastStep = i;
      break;
    }
  }
  if (lastStep < 0) return [...rowsOf(work), ...active];
  const folded = work.slice(0, lastStep + 1).filter((entry) => entry.kind !== "images");
  const shown = work.slice(0, lastStep + 1).filter((entry) => entry.kind === "images");
  const after = work.slice(lastStep + 1);
  const steps: Step[] = [];
  for (const entry of folded) {
    if (entry.kind === "step") {
      steps.push(stepOf(entry));
    }
  }
  const label: WorkLabel = explicitLabel ?? { kind: "summary", summary: summarizeSteps(steps) };
  return [
    { kind: "work", id: folded[0].id, label, blocks: blocksOf(folded) },
    ...rowsOf(shown),
    ...rowsOf(after),
    ...active,
  ];
}

function blocksOf(work: Entry[]): WorkBlock[] {
  const blocks: WorkBlock[] = [];
  let pendingSteps: StepRow[] = [];
  const flush = () => {
    if (pendingSteps.length === 0) return;
    blocks.push({
      kind: "steps",
      id: pendingSteps[0].id,
      groups: groupSteps(pendingSteps),
    });
    pendingSteps = [];
  };
  for (const entry of work) {
    if (entry.kind === "step" && entry.subagent) {
      flush();
      const row = { id: entry.id, step: stepOf(entry) };
      const last = blocks.at(-1);
      if (last?.kind === "agents") last.steps.push(row);
      else blocks.push({ kind: "agents", id: row.id, steps: [row] });
    } else if (entry.kind === "step") {
      pendingSteps.push({ id: entry.id, step: stepOf(entry) });
    } else if (entry.kind === "text") {
      flush();
      blocks.push({ kind: "text", id: entry.id, text: entry.text });
    }
  }
  flush();
  return blocks;
}

function groupSteps(steps: StepRow[]): StepGroup[] {
  const groups: StepGroup[] = [];
  for (const row of steps) {
    const looks: Action[] = ["read", "search"];
    const isLook = looks.includes(row.step.action);
    const last = groups[groups.length - 1];
    if (isLook && last && last.kind === "looked") {
      last.steps.push(row);
    } else if (isLook) {
      groups.push({ kind: "looked", id: row.id, steps: [row] });
    } else {
      groups.push({ kind: "single", step: row });
    }
  }
  return groups;
}

function rowsOf(work: Entry[]): OutlineRow[] {
  const rows: OutlineRow[] = [];
  let run: Entry[] = [];
  for (const entry of work) {
    if (entry.kind !== "images") {
      run.push(entry);
      continue;
    }
    rows.push(...blocksOf(run), { kind: "images", id: entry.id, images: entry.images });
    run = [];
  }
  return [...rows, ...blocksOf(run)];
}

function isRunningStep(entry: Entry): boolean {
  return entry.kind === "step" && entry.status === "running" && !entry.subagent && !entry.is_background;
}

function isRunningAgent(entry: Entry): boolean {
  return entry.kind === "step" && entry.status === "running" && Boolean(entry.subagent);
}

function runningOf(work: Entry[], isMatch: (entry: Entry) => boolean): StepRow | null {
  const entry = work.findLast(isMatch);
  return entry?.kind === "step" ? { id: entry.id, step: stepOf(entry) } : null;
}

function openQuestionOf(entries: Entry[]): OpenQuestion | null {
  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i];
    if (entry.kind === "question" && entry.is_open) {
      return { entry: entry.id, questions: entry.questions };
    }
  }
  return null;
}

function endingOf(turn: Turn | null): Ending | null {
  const end = turn?.end;
  if (!end) return null;
  if (end.outcome.kind === "done") {
    return { kind: "done", durationMs: Math.max(0, end.at_ms - turn.started_at_ms) };
  }
  if (end.outcome.kind === "stopped") {
    return { kind: "stopped" };
  }
  return { kind: "failed", message: end.outcome.message };
}

function stepOf(entry: Extract<Entry, { kind: "step" }>): Step {
  return {
    action: entry.action,
    target: entry.target,
    status: entry.status,
    added: entry.added,
    removed: entry.removed,
    subagent: entry.subagent,
    is_background: entry.is_background,
  };
}
