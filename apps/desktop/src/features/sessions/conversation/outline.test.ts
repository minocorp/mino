import { describe, expect, it } from "vitest";

import type { Action, Entry, Outcome, Turn } from "@mino/client";

import { createOutliner, outline, undoCounts } from "./outline";

const mine = (id: number, text: string, is_read = true): Entry => ({ id, turn: 1, kind: "message", text, is_read });
const said = (id: number, text: string): Entry => ({ id, turn: 1, kind: "text", text });
const did = (id: number, action: Action, target: string, status: "done" | "running" = "done"): Entry => ({
  id,
  turn: 1,
  kind: "step",
  action,
  target,
  status,
});
const ended = (outcome: Outcome = { kind: "done" }): Turn => ({
  id: 1,
  started_at_ms: 0,
  end: { at_ms: 400_000, outcome },
});

const kinds = (entries: Entry[], turns: Turn[] = []) =>
  outline({ entries, turns, hasEarlier: false })[0].pieces.map((piece) => piece.kind);

describe("outline", () => {
  it("folds finished work and leaves the answer open", () => {
    const [turn] = outline({
      entries: [
        mine(1, "Fix it"),
        said(2, "I will look."),
        did(3, "read", "a.ts"),
        did(4, "edit", "a.ts"),
        said(5, "Fixed."),
      ],
      turns: [ended()],
      hasEarlier: false,
    });
    expect(turn.pieces).toMatchObject([
      { kind: "message", opensTurn: true },
      { kind: "work", label: "Worked for 6m 40s", blocks: [{ kind: "text" }, { kind: "steps" }] },
      { kind: "text", text: "Fixed." },
    ]);
    expect(turn.answer).toBe("Fixed.");
  });

  it("shows no fold for a plain reply", () => {
    expect(kinds([mine(1, "Hi"), said(2, "Hello")], [ended()])).toEqual(["message", "text"]);
  });

  it("keeps running work open and names the current step", () => {
    const entries = [mine(1, "Go"), said(2, "Looking."), did(3, "run", "ls"), did(4, "edit", "b.ts", "running")];
    const [turn] = outline({ entries, turns: [{ id: 1, started_at_ms: 0 }], hasEarlier: false });
    expect(turn.pieces.map((piece) => piece.kind)).toEqual(["message", "text", "steps"]);
    expect(turn.running).toMatchObject({ target: "b.ts" });
    expect(turn.isOver).toBe(false);
  });

  it("keeps messages the agent has not read apart", () => {
    const [turn] = outline({ entries: [mine(1, "Go"), mine(2, "Also this", false)], turns: [], hasEarlier: false });
    expect(turn.pieces).toHaveLength(1);
    expect(turn.waiting).toMatchObject([{ text: "Also this" }]);
  });

  it("folds work before a later message under its own summary", () => {
    const entries = [mine(1, "Go"), did(2, "run", "ls"), mine(3, "Wait"), did(4, "edit", "a.ts"), said(5, "Ok")];
    const [turn] = outline({ entries, turns: [ended()], hasEarlier: false });
    expect(turn.pieces).toMatchObject([
      { kind: "message", opensTurn: true },
      { kind: "work", label: "Ran 1 command" },
      { kind: "message", opensTurn: false },
      { kind: "work", label: "Worked for 6m 40s" },
      { kind: "text" },
    ]);
  });

  it("turns answered questions into conversation", () => {
    const question: Entry = {
      id: 2,
      turn: 1,
      kind: "question",
      questions: [
        { text: "Color?", options: [], is_multiple: false },
        { text: "Size?", options: [], is_multiple: false },
      ],
      answers: ["Blue", "Large"],
      is_open: false,
    };
    const [turn] = outline({ entries: [mine(1, "Ask"), question], turns: [], hasEarlier: false });
    expect(turn.pieces.slice(1)).toMatchObject([
      { kind: "text", text: "Color?" },
      { kind: "answer", text: "Blue" },
      { kind: "text", text: "Size?" },
      { kind: "answer", text: "Large" },
    ]);
  });

  it("says when a turn was stopped before any work", () => {
    expect(kinds([mine(1, "Go")], [ended({ kind: "stopped" })])).toEqual(["message", "stopped"]);
  });

  it("carries the failure message", () => {
    const [turn] = outline({ entries: [mine(1, "Go")], turns: [ended({ kind: "failed", message: "limit" })], hasEarlier: false });
    expect(turn.failure).toBe("limit");
  });

  it("reuses the outline of turns that did not change", () => {
    const outliner = createOutliner();
    const first = mine(1, "a");
    const second = { ...mine(2, "b"), turn: 2 };
    const before = outliner({ entries: [first, second], turns: [], hasEarlier: false });
    const after = outliner({ entries: [first, { ...mine(2, "b!"), turn: 2 }], turns: [], hasEarlier: false });
    expect(after[0]).toBe(before[0]);
    expect(after[1]).not.toBe(before[1]);
  });

  it("counts each undone file once", () => {
    const changes = (...paths: string[]) => paths.map((path) => ({ path, added: 1, removed: 0 }));
    const turns = outline({
      entries: [mine(1, "a"), { ...mine(2, "b"), turn: 2 }, { ...mine(3, "c"), turn: 3 }],
      turns: [
        { ...ended(), changes: changes("x") },
        { ...ended(), id: 2, changes: changes("y") },
        { ...ended(), id: 3, changes: changes("y", "z") },
      ],
      hasEarlier: false,
    });
    expect(undoCounts(turns).get(2)).toBe(2);
    expect(undoCounts(turns).get(1)).toBe(3);
  });
});
