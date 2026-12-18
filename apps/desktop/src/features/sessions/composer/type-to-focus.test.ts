import { describe, expect, it } from "vitest";

import { startsTyping } from "./type-to-focus";

const press = (key: string, held: Partial<KeyboardEvent> = {}) => ({
  key,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  isComposing: false,
  defaultPrevented: false,
  ...held,
});

describe("startsTyping", () => {
  it("takes printable keys", () => {
    expect(startsTyping(press("a"), false)).toBe(true);
    expect(startsTyping(press("한"), false)).toBe(true);
  });

  it("leaves shortcuts, named keys and space alone", () => {
    expect(startsTyping(press("k", { metaKey: true }), false)).toBe(false);
    expect(startsTyping(press("Enter"), false)).toBe(false);
    expect(startsTyping(press(" "), false)).toBe(false);
  });

  it("leaves digits to a question that picks options by number", () => {
    expect(startsTyping(press("2"), true)).toBe(false);
    expect(startsTyping(press("2"), false)).toBe(true);
  });

  it("leaves keys someone else already took", () => {
    expect(startsTyping(press("a", { defaultPrevented: true }), false)).toBe(false);
  });
});
