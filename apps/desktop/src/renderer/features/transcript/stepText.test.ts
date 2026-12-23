import { expect, test } from "bun:test";
import type { Step } from "@mino/proto";

import { describeProgress, describeSteps } from "./stepText";

const step = (action: Step["action"], target: string): Step => ({ action, target, status: "done" });

test("summarizes steps by distinct file and by run", () => {
  const steps = [
    step("edit", "a.ts"),
    step("edit", "a.ts"),
    step("run", "ls"),
    step("run", "ls"),
    step("read", "b.ts"),
  ];
  expect(describeSteps(steps)).toBe("Edited 1 file, ran 2 commands, and read 1 file");
  expect(describeSteps([])).toBe("Worked");
});

test("names the running step by file name", () => {
  expect(describeProgress(step("edit", "src/deep/a.ts"))).toBe("Editing a.ts");
  expect(describeProgress(null)).toBe("Thinking…");
  const agent = { ...step("use", "Read the docs"), subagent: { id: "a1", started_at_ms: 1 } };
  expect(describeProgress(agent)).toBe("Running agent: Read the docs");
});
