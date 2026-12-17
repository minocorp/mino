import { describe, expect, it } from "vitest";

import type { Question } from "@mino/client";

import { answerOf, togglePick } from "./answers";

const question = (is_multiple: boolean): Question => ({
  text: "Which?",
  options: [{ label: "Small" }, { label: "Large" }],
  is_multiple,
});

describe("answers", () => {
  it("prefers typed text when one answer is asked for", () => {
    expect(answerOf(question(false), ["Small"], "")).toBe("Small");
    expect(answerOf(question(false), ["Small"], " Medium ")).toBe("Medium");
  });

  it("joins picked options with typed text", () => {
    expect(answerOf(question(true), ["Small", "Large"], "Medium")).toBe("Small, Large, Medium");
  });

  it("keeps picked options in the order they are shown", () => {
    const picks = togglePick(question(true), ["Large"], "Small");
    expect(picks).toEqual(["Small", "Large"]);
    expect(togglePick(question(true), picks, "Large")).toEqual(["Small"]);
  });
});
