import type { Entry, History, TranscriptEvent, Turn } from "./protocol";

export type Transcript = {
  entries: readonly Entry[];
  turns: readonly Turn[];
  hasEarlier: boolean;
};

type Snapshot = Extract<TranscriptEvent, { kind: "snapshot" }>;

export const EMPTY_TRANSCRIPT: Transcript = { entries: [], turns: [], hasEarlier: false };

export function applyEvent(transcript: Transcript, event: TranscriptEvent): Transcript {
  switch (event.kind) {
    case "snapshot":
      return withSnapshot(transcript, event);
    case "entry":
      return { ...transcript, entries: upsert(transcript.entries, event.entry) };
    case "append":
      return { ...transcript, entries: append(transcript.entries, event.id, event.text) };
    case "remove":
      return { ...transcript, entries: remove(transcript.entries, event.id) };
    case "turn":
      return { ...transcript, turns: upsert(transcript.turns, event.turn) };
    default:
      return transcript;
  }
}

export function withHistory(transcript: Transcript, history: History): Transcript {
  const first = transcript.turns[0]?.id ?? Number.POSITIVE_INFINITY;
  return {
    entries: [...history.entries.filter((entry) => entry.turn < first), ...transcript.entries],
    turns: [...history.turns.filter((turn) => turn.id < first), ...transcript.turns],
    hasEarlier: history.has_earlier ?? false,
  };
}

function withSnapshot(transcript: Transcript, { entries, turns, has_earlier }: Snapshot): Transcript {
  const first = turns[0]?.id;
  const last = transcript.turns.at(-1)?.id;
  const isJoined = has_earlier === true && first !== undefined && last !== undefined && last >= first;
  if (!isJoined) {
    return { entries, turns, hasEarlier: has_earlier ?? false };
  }
  return {
    entries: [...transcript.entries.filter((entry) => entry.turn < first), ...entries],
    turns: [...transcript.turns.filter((turn) => turn.id < first), ...turns],
    hasEarlier: transcript.hasEarlier,
  };
}

function upsert<T extends { id: number }>(items: readonly T[], item: T): readonly T[] {
  const index = positionOf(items, item.id);
  const replaced = items[index]?.id === item.id ? 1 : 0;
  return [...items.slice(0, index), item, ...items.slice(index + replaced)];
}

function append(entries: readonly Entry[], id: number, text: string): readonly Entry[] {
  const index = positionOf(entries, id);
  const entry = entries[index];
  if (entry?.id !== id || entry.kind !== "text") {
    return entries;
  }
  const next = entries.slice();
  next[index] = { ...entry, text: entry.text + text };
  return next;
}

function remove(entries: readonly Entry[], id: number): readonly Entry[] {
  const index = positionOf(entries, id);
  if (entries[index]?.id !== id) {
    return entries;
  }
  return [...entries.slice(0, index), ...entries.slice(index + 1)];
}

function positionOf(items: readonly { id: number }[], id: number): number {
  let low = 0;
  let high = items.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (items[middle].id < id) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low;
}
