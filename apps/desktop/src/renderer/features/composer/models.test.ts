import { expect, test } from "bun:test";
import type { AgentCatalog } from "@mino/proto";

import { chooseModel, listModels, resolveStartingChoice } from "./models";

const catalogs: AgentCatalog[] = [
  {
    agent: "claude",
    name: "Claude Code",
    commands: [],
    models: [
      { id: "small", name: "Small", efforts: ["low", "medium"], default_effort: "medium", is_default: false },
      { id: "large", name: "Large", efforts: ["low", "high"], default_effort: "high", is_default: true },
    ],
  },
];

test("starts with the last model when it still exists", () => {
  const last = { agent: "claude", model: "small", effort: "low" } as const;
  expect(resolveStartingChoice(catalogs, last)).toEqual(last);
});

test("falls back to the default model", () => {
  const choice = { agent: "claude", model: "large", effort: "high" } as const;
  expect(resolveStartingChoice(catalogs, null)).toEqual(choice);
  expect(resolveStartingChoice(catalogs, { agent: "codex", model: "gone", effort: null })).toEqual(choice);
  expect(resolveStartingChoice([], null)).toBeNull();
});

test("uses the highest effort when the preferred one is missing", () => {
  const [small] = listModels(catalogs);
  expect(chooseModel(small, "max").effort).toBe("medium");
});
