import { describe, expect, it } from "vitest";

import { hotkeyLabel, isHotkey } from "./hotkey";

const press = (key: string, code: string, held: Partial<KeyboardEvent> = {}) => ({
  key,
  code,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  ...held,
});

describe("isHotkey", () => {
  it("uses command on a mac and control elsewhere", () => {
    expect(isHotkey(press("n", "KeyN", { metaKey: true }), "n", "mac")).toBe(true);
    expect(isHotkey(press("n", "KeyN", { ctrlKey: true }), "n", "mac")).toBe(false);
    expect(isHotkey(press("n", "KeyN", { ctrlKey: true }), "n", "other")).toBe(true);
  });

  it("finds the key from its place when a Korean layout types a jamo", () => {
    expect(isHotkey(press("ㅜ", "KeyN", { metaKey: true }), "n", "mac")).toBe(true);
    expect(isHotkey(press("ㅠ", "KeyB", { metaKey: true }), "n", "mac")).toBe(false);
  });

  it("follows the typed letter on other latin layouts", () => {
    expect(isHotkey(press("b", "KeyN", { metaKey: true }), "n", "mac")).toBe(false);
    expect(isHotkey(press("b", "KeyN", { metaKey: true }), "b", "mac")).toBe(true);
  });

  it("ignores presses with extra modifiers", () => {
    expect(isHotkey(press("n", "KeyN", { metaKey: true, shiftKey: true }), "n", "mac")).toBe(false);
    expect(isHotkey(press(",", "Comma", { metaKey: true, altKey: true }), ",", "mac")).toBe(false);
  });
});

describe("hotkeyLabel", () => {
  it("names the keys the way each platform does", () => {
    expect(hotkeyLabel("k", "mac")).toBe("⌘K");
    expect(hotkeyLabel("k", "other")).toBe("Ctrl+K");
  });
});
