import { describe, expect, it } from "vitest";

import { parseDiff } from "./parse-diff";

describe("parseDiff", () => {
  it("numbers lines as they are in the new file", () => {
    expect(parseDiff("@@ -3,3 +3,3 @@ fn main\n same\n-old\n+new\n end\n")).toEqual([
      { kind: "context", text: "same", number: 3 },
      { kind: "removed", text: "old" },
      { kind: "added", text: "new", number: 4 },
      { kind: "context", text: "end", number: 5 },
    ]);
  });

  it("leaves a gap between distant changes", () => {
    const lines = parseDiff("@@ -1 +1 @@\n-a\n+b\n@@ -9 +9 @@\n-c\n+d\n");
    expect(lines.map((line) => line.kind)).toEqual(["removed", "added", "gap", "removed", "added"]);
  });

  it("skips the missing newline note", () => {
    const lines = parseDiff("@@ -1 +1 @@\n-a\n\\ No newline at end of file\n+b\n");
    expect(lines).toHaveLength(2);
  });

  it("has no lines for an empty diff", () => {
    expect(parseDiff("")).toEqual([]);
  });
});
