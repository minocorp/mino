import { describe, expect, it } from "vitest";

import type { Entry, TranscriptEvent, Turn } from "./protocol";
import { EMPTY_TRANSCRIPT, applyEvent, withHistory } from "./transcript";

const text = (id: number, words: string, turn = 1): Entry => ({ id, turn, kind: "text", text: words });
const turn = (id: number): Turn => ({ id, started_at_ms: id });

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
    expect(transcript.hasEarlier).toBe(false);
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

  it("keeps every other entry as it was while text streams", () => {
    const before = play({ kind: "entry", entry: text(1, "done") }, { kind: "entry", entry: text(2, "Hel") });
    const after = applyEvent(before, { kind: "append", id: 2, text: "lo" });
    expect(after.entries[0]).toBe(before.entries[0]);
    expect(after.turns).toBe(before.turns);
  });

  it("removes entries", () => {
    const transcript = play(
      { kind: "entry", entry: text(1, "gone") },
      { kind: "remove", id: 1 },
    );
    expect(transcript.entries).toEqual([]);
  });

  it("keeps loaded history when a later snapshot overlaps it", () => {
    const loaded = withHistory(
      play({ kind: "snapshot", entries: [text(5, "recent", 2)], turns: [turn(2)], has_earlier: true }),
      { entries: [text(1, "older", 1)], turns: [turn(1)] },
    );
    const transcript = applyEvent(loaded, {
      kind: "snapshot",
      entries: [text(5, "recent", 2), text(6, "newer", 3)],
      turns: [turn(2), turn(3)],
      has_earlier: true,
    });
    expect(transcript.turns.map(({ id }) => id)).toEqual([1, 2, 3]);
    expect(transcript.entries.map(({ id }) => id)).toEqual([1, 5, 6]);
    expect(transcript.hasEarlier).toBe(false);
  });

  it("drops loaded history that a later snapshot no longer reaches", () => {
    const loaded = withHistory(
      play({ kind: "snapshot", entries: [text(5, "recent", 2)], turns: [turn(2)], has_earlier: true }),
      { entries: [text(1, "older", 1)], turns: [turn(1)], has_earlier: true },
    );
    const transcript = applyEvent(loaded, {
      kind: "snapshot",
      entries: [text(9, "much later", 7)],
      turns: [turn(7)],
      has_earlier: true,
    });
    expect(transcript.turns.map(({ id }) => id)).toEqual([7]);
    expect(transcript.hasEarlier).toBe(true);
  });
});

describe("withHistory", () => {
  it("puts earlier turns in front", () => {
    const recent = play({ kind: "snapshot", entries: [text(5, "recent", 2)], turns: [turn(2)], has_earlier: true });
    const transcript = withHistory(recent, {
      entries: [text(1, "older", 1)],
      turns: [turn(1)],
      has_earlier: false,
    });
    expect(transcript.entries.map(({ id }) => id)).toEqual([1, 5]);
    expect(transcript.turns.map(({ id }) => id)).toEqual([1, 2]);
    expect(transcript.hasEarlier).toBe(false);
  });
});
