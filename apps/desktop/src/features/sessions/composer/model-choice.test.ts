import { describe, expect, it } from "vitest";

import type { AgentCatalog, Model, ModelChoice } from "@mino/client";

import { chooseModel, startingChoice } from "./model-choice";

const model = (id: string, change: Partial<Model> = {}): Model => ({
  id,
  name: id,
  efforts: ["low", "high"],
  default_effort: "low",
  is_default: false,
  ...change,
});

const catalogs: AgentCatalog[] = [
  { agent: "claude", name: "Claude Code", models: [], commands: [], error: "not installed" },
  { agent: "codex", name: "Codex", models: [model("a"), model("b", { is_default: true })], commands: [] },
];

describe("model choice", () => {
  it("starts with the default model of the first usable agent", () => {
    expect(startingChoice(catalogs, null)).toEqual({ agent: "codex", model: "b", effort: "low" });
  });

  it("keeps the last choice while it is available", () => {
    const last: ModelChoice = { agent: "codex", model: "a", effort: "high" };
    expect(startingChoice(catalogs, last)).toEqual(last);
    expect(startingChoice(catalogs, { agent: "codex", model: "gone" })?.model).toBe("b");
  });

  it("has no choice when no agent is usable", () => {
    expect(startingChoice([catalogs[0]], null)).toBeNull();
  });

  it("keeps the effort a model supports and falls back to its highest", () => {
    expect(chooseModel("codex", model("a"), "high").effort).toBe("high");
    expect(chooseModel("codex", model("a"), "max").effort).toBe("high");
    expect(chooseModel("codex", model("a", { efforts: [], default_effort: undefined }), "max").effort).toBeUndefined();
  });
});
