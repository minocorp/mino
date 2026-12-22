import type { Entry, History, TranscriptEvent, Turn } from "@mino/proto";

export interface TranscriptState {
  entries: Entry[];
  turns: Turn[];
  hasEarlier: boolean;
}

export type ChangedTurns = { kind: "all" } | { kind: "turns"; ids: Set<number> };

export function createTranscript(): TranscriptState {
  return { entries: [], turns: [], hasEarlier: false };
}

export function applyTranscriptEvent(state: TranscriptState, event: TranscriptEvent): ChangedTurns {
  switch (event.kind) {
    case "snapshot": {
      state.entries = [...event.entries];
      state.turns = [...event.turns];
      state.hasEarlier = Boolean(event.has_earlier);
      return { kind: "all" };
    }
    case "entry": {
      const idx = state.entries.findIndex((e) => e.id === event.entry.id);
      if (idx >= 0) {
        state.entries[idx] = event.entry;
      } else {
        state.entries.push(event.entry);
      }
      return { kind: "turns", ids: new Set([event.entry.turn]) };
    }
    case "append": {
      const entry = state.entries.find((e) => e.id === event.id);
      if (entry && entry.kind === "text") {
        entry.text += event.text;
        return { kind: "turns", ids: new Set([entry.turn]) };
      }
      return { kind: "turns", ids: new Set() };
    }
    case "remove": {
      const idx = state.entries.findIndex((e) => e.id === event.id);
      if (idx >= 0) {
        const turnId = state.entries[idx].turn;
        state.entries.splice(idx, 1);
        return { kind: "turns", ids: new Set([turnId]) };
      }
      return { kind: "turns", ids: new Set() };
    }
    case "turn": {
      const idx = state.turns.findIndex((t) => t.id === event.turn.id);
      if (idx >= 0) {
        state.turns[idx] = event.turn;
      } else {
        state.turns.push(event.turn);
        state.turns.sort((a, b) => a.id - b.id);
      }
      return { kind: "turns", ids: new Set([event.turn.id]) };
    }
  }
}

export function prependHistory(state: TranscriptState, history: History): void {
  const existingEntryIds = new Set(state.entries.map((e) => e.id));
  const newEntries = history.entries.filter((e) => !existingEntryIds.has(e.id));
  state.entries = [...newEntries, ...state.entries];

  const existingTurnIds = new Set(state.turns.map((t) => t.id));
  const newTurns = history.turns.filter((t) => !existingTurnIds.has(t.id));
  state.turns = [...newTurns, ...state.turns].sort((a, b) => a.id - b.id);
  state.hasEarlier = Boolean(history.has_earlier);
}
