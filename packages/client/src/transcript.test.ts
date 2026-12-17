import { describe, expect, it } from "vitest";

import type { Entry, TranscriptEvent } from "./protocol";
import { EMPTY_TRANSCRIPT, applyEvent } from "./transcript";

const text = (id: number, words: string): Entry => ({ id, turn: 1, kind: "text", text: words });

function play(...events: TranscriptEvent[]) {
  return events.reduce(applyEvent, EMPTY_TRANSCRIPT);
}

describe("applyEvent", () => {
  it("replaces everything with a new snapshot", () => {
    const transcript = play(
      { kind: "entry", entry: text(1, "old") },
      { kind: "snapshot", entries: [text(4, "new")], turns: [{ id: 2, started_at_ms: 5 }] },
    );
    expect(transcript.entries).toEqual([text(4, "new")]);
    expect(transcript.turns).toEqual([{ id: 2, started_at_ms: 5 }]);
  });

  it("keeps entries in id order and replaces known ones", () => {
    const transcript = play(
      { kind: "entry", entry: text(3, "third") },
      { kind: "entry", entry: text(1, "first") },
      { kind: "entry", entry: text(3, "changed") },
    );
    expect(transcript.entries).toEqual([text(1, "first"), text(3, "changed")]);
  });

  it("appends streamed text to its entry", () => {
    const transcript = play(
      { kind: "entry", entry: text(1, "Hel") },
      { kind: "append", id: 1, text: "lo" },
    );
    expect(transcript.entries).toEqual([text(1, "Hello")]);
  });

  it("removes entries", () => {
    const transcript = play(
      { kind: "entry", entry: text(1, "gone") },
      { kind: "remove", id: 1 },
    );
    expect(transcript.entries).toEqual([]);
  });
});
