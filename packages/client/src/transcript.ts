import type { Entry, TranscriptEvent, Turn } from "./protocol";

export type Transcript = {
  entries: readonly Entry[];
  turns: readonly Turn[];
};

export const EMPTY_TRANSCRIPT: Transcript = { entries: [], turns: [] };

export function applyEvent(transcript: Transcript, event: TranscriptEvent): Transcript {
  switch (event.kind) {
    case "snapshot":
      return { entries: event.entries, turns: event.turns };
    case "entry":
      return { ...transcript, entries: upsert(transcript.entries, event.entry) };
    case "append":
      return { ...transcript, entries: append(transcript.entries, event.id, event.text) };
    case "remove":
      return { ...transcript, entries: transcript.entries.filter((entry) => entry.id !== event.id) };
    case "turn":
      return { ...transcript, turns: upsert(transcript.turns, event.turn) };
    default:
      return transcript;
  }
}

function upsert<T extends { id: number }>(items: readonly T[], item: T): readonly T[] {
  const before = items.filter((known) => known.id < item.id);
  const after = items.filter((known) => known.id > item.id);
  return [...before, item, ...after];
}

function append(entries: readonly Entry[], id: number, text: string): readonly Entry[] {
  return entries.map((entry) =>
    entry.id === id && entry.kind === "text" ? { ...entry, text: entry.text + text } : entry,
  );
}
