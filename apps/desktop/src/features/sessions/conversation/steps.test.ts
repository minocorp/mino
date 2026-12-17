import { describe, expect, it } from "vitest";

import type { Action, StepEntry } from "@mino/client";

import { progressOf, rowsOf, summaryOf } from "./steps";

const did = (id: number, action: Action, target: string): StepEntry => ({
  id,
  turn: 1,
  kind: "step",
  action,
  target,
  status: "done",
});

describe("steps", () => {
  it("counts edited files once and every command", () => {
    const steps = [
      did(1, "edit", "a.ts"),
      did(2, "edit", "a.ts"),
      did(3, "run", "ls"),
      did(4, "run", "ls"),
      did(5, "read", "b.ts"),
      did(6, "search", "total"),
    ];
    expect(summaryOf(steps)).toBe("Edited 1 file, ran 2 commands, read 1 file, searched code");
  });

  it("puts neighboring reads and searches on one row", () => {
    const rows = rowsOf([did(1, "read", "a"), did(2, "search", "b"), did(3, "run", "c"), did(4, "read", "d")]);
    expect(rows.map((row) => row.kind)).toEqual(["reads", "step", "reads"]);
  });

  it("names the file being edited without its folder", () => {
    expect(progressOf(did(1, "edit", "src/cart/total.ts"))).toBe("Editing total.ts");
    expect(progressOf(null)).toBe("Thinking");
  });
});
