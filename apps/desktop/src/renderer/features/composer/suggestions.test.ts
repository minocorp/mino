import { expect, test } from "bun:test";

import { findTrigger, suggestCommands } from "./suggestions";

test("opens commands only at the start of the message", () => {
  expect(findTrigger("/rev")).toEqual({ kind: "command", query: "rev" });
  expect(findTrigger("run /rev")).toBeNull();
  expect(findTrigger("/review this")).toBeNull();
});

test("opens file mentions after whitespace", () => {
  expect(findTrigger("look at @src/a")).toEqual({ kind: "file", query: "src/a" });
  expect(findTrigger("@")).toEqual({ kind: "file", query: "" });
  expect(findTrigger("me@example")).toBeNull();
});

test("lists prefix matches before other matches", () => {
  const commands = ["preview", "review", "test"].map((name) => ({ name, description: "" }));
  expect(suggestCommands(commands, "re").map((item) => item.label)).toEqual(["/review", "/preview"]);
});
