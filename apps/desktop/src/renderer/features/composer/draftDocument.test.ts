import { expect, test } from "bun:test";

import { documentOf } from "./draftDocument";

test("keeps line breaks and markup in a plain draft", () => {
  expect(documentOf({ text: "<b>one</b>\n\ntwo" }).content).toEqual([
    { type: "paragraph", content: [{ type: "text", text: "<b>one</b>" }] },
    { type: "paragraph", content: [] },
    { type: "paragraph", content: [{ type: "text", text: "two" }] },
  ]);
});

test("prefers the saved document so mentions survive", () => {
  const document = {
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "mention", attrs: { id: "src/a.ts", label: "a.ts" } }] }],
  };
  expect(documentOf({ text: "@src/a.ts", document })).toBe(document);
});

test("starts empty without a draft", () => {
  expect(documentOf(undefined).content).toEqual([{ type: "paragraph", content: [] }]);
});
