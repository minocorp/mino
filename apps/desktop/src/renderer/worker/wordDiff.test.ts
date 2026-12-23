import { expect, test } from "bun:test";

import type { CodeSpan, ParsedDiffLine } from "./types";
import { markWordChanges } from "./wordDiff";

const line = (kind: "add" | "del", ...spans: CodeSpan[]): ParsedDiffLine => ({
  kind,
  oldLine: 1,
  newLine: 1,
  text: spans.map((span) => span.text).join(""),
  spans,
});

const changedText = ({ spans }: ParsedDiffLine) =>
  spans
    .filter((span) => span.changed)
    .map((span) => span.text)
    .join("");

test("marks changed words and keeps syntax colors", () => {
  const before = line("del", { text: "const ", color: "red" }, { text: "limit = 10;", color: "blue" });
  const after = line("add", { text: "const ", color: "red" }, { text: "limit = 20;", color: "blue" });
  markWordChanges(before, after);
  expect(changedText(before)).toBe("10");
  expect(changedText(after)).toBe("20");
  expect(after.spans.map((span) => span.text).join("")).toBe("const limit = 20;");
  expect(after.spans.find((span) => span.changed)?.color).toBe("blue");
});

test("leaves unrelated lines unmarked", () => {
  const before = line("del", { text: "serve(prefixed).await;" });
  const after = line("add", { text: "if len == HTTP_GET_PREFIX.len() {" });
  markWordChanges(before, after);
  expect(changedText(before)).toBe("");
  expect(changedText(after)).toBe("");
});
