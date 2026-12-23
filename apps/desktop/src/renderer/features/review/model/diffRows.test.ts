import { expect, test } from "bun:test";

import type { ParsedDiffLine, ParsedFileDiff } from "@/shared/lib/render/types";
import { buildDiffRows } from "./diffRows";

const line = (kind: ParsedDiffLine["kind"], oldLine: number | null, newLine: number | null): ParsedDiffLine => ({
  kind,
  oldLine,
  newLine,
  text: "",
  spans: [],
});

const hunk = line("hunk", null, null);
const removed = line("del", 1, null);
const added = line("add", null, 1);
const context = line("context", 9, 9);

const file: ParsedFileDiff = {
  path: "a.ts",
  added: 1,
  removed: 1,
  lang: "ts",
  unified: [hunk, removed, added, hunk, context],
  split: [
    { left: hunk, right: hunk },
    { left: removed, right: added },
    { left: hunk, right: hunk },
    { left: context, right: context },
  ],
};

const kinds = (mode: "unified" | "split", draft: Parameters<typeof buildDiffRows>[1]["draft"] = null) =>
  buildDiffRows([file], { mode, isOpen: () => true, draft }).map((row) => row.kind);

test("separates hunks but leaves no gap under the file header", () => {
  expect(kinds("unified")).toEqual(["file", "unified", "unified", "gap", "unified"]);
  expect(kinds("split")).toEqual(["file", "split", "gap", "split"]);
});

test("lists only the header of a closed file", () => {
  const rows = buildDiffRows([file], { mode: "unified", isOpen: () => false, draft: null });
  expect(rows.map((row) => row.kind)).toEqual(["file"]);
});

test("opens the comment box under the commented line on the right side", () => {
  const draft = { file: "a.ts", line: 1, side: "old" } as const;
  expect(kinds("unified", draft)).toEqual(["file", "unified", "comment", "unified", "gap", "unified"]);
  expect(kinds("split", draft)).toEqual(["file", "split", "comment", "gap", "split"]);
});
