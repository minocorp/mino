import { expect, test } from "bun:test";

import { highlightCode } from "./code";

const textOf = async (path: string, text: string) =>
  (await highlightCode(path, text)).map((spans) => spans.map((span) => span.text).join(""));

test("keeps every line of a file and drops the final newline", async () => {
  expect(await textOf("a.ts", "const a = 1;\r\n\r\nconst b = 2;\n")).toEqual(["const a = 1;", "", "const b = 2;"]);
  expect(await textOf("notes", "one\ntwo\n")).toEqual(["one", "two"]);
  expect(await textOf("empty.ts", "")).toEqual([""]);
});

test("colors code across lines", async () => {
  const [, inside] = await highlightCode("a.ts", "/* one\n two */");
  expect(inside[0].color).toContain("comment");
});

test("leaves very large files plain", async () => {
  const [line] = await highlightCode("a.ts", `const a = "${"x".repeat(200_000)}";`);
  expect(line).toHaveLength(1);
  expect(line[0].color).toBeUndefined();
});
