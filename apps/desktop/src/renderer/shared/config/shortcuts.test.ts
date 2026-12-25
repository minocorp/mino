import { expect, test } from "bun:test";

import { formatShortcut, formatShortcutKeys, matchShortcut, shortcutParts } from "./shortcuts";

const press = (
  key: string,
  options: { metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean; altKey?: boolean } = {},
) => ({
  key,
  metaKey: options.metaKey ?? true,
  ctrlKey: options.ctrlKey ?? false,
  shiftKey: options.shiftKey ?? false,
  altKey: options.altKey ?? false,
});

test("matches a command by its printed keys on macOS", () => {
  expect(matchShortcut(press("k"), "darwin")).toBe("open-search");
  expect(matchShortcut(press("["), "darwin")).toBe("nav-back");
  expect(matchShortcut(press("Enter", { shiftKey: true }), "darwin")).toBe("next-needed");
});

test("keeps shifted shortcuts apart", () => {
  expect(matchShortcut(press("O", { shiftKey: true }), "darwin")).toBe("add-project");
  expect(matchShortcut(press("o"), "darwin")).toBeNull();
  expect(matchShortcut(press("N", { shiftKey: true }), "darwin")).toBeNull();
});

test("ignores plain typing", () => {
  expect(matchShortcut(press("k", { metaKey: false }), "darwin")).toBeNull();
  expect(matchShortcut(press("k", { metaKey: false }), "win32")).toBeNull();
});

test("opens sessions by number and leaves the screenshot keys alone", () => {
  expect(matchShortcut(press("1"), "darwin")).toBe("open-session-1");
  expect(matchShortcut(press("9"), "darwin")).toBe("open-session-9");
  expect(matchShortcut(press("0"), "darwin")).toBeNull();
  expect(matchShortcut(press("3", { shiftKey: true }), "darwin")).toBeNull();
});

test("macOS ignores Ctrl shortcuts and AltGr combinations", () => {
  expect(matchShortcut(press("p", { metaKey: false, ctrlKey: true }), "darwin")).toBeNull();
  expect(matchShortcut(press("n", { metaKey: false, ctrlKey: true }), "darwin")).toBeNull();
  expect(matchShortcut(press("[", { metaKey: false, ctrlKey: true }), "darwin")).toBeNull();
  expect(matchShortcut(press("k", { metaKey: true, ctrlKey: true }), "darwin")).toBeNull();
  expect(matchShortcut(press("k", { metaKey: true, altKey: true }), "darwin")).toBeNull();
  expect(matchShortcut(press("[", { metaKey: false, ctrlKey: true, altKey: true }), "darwin")).toBeNull();
});

test("Windows and Linux match Ctrl shortcuts and ignore Meta and AltGr", () => {
  for (const platform of ["win32", "linux"]) {
    expect(matchShortcut(press("p", { metaKey: false, ctrlKey: true }), platform)).toBe("find-file");
    expect(matchShortcut(press("n", { metaKey: false, ctrlKey: true }), platform)).toBe("new-session");
    expect(matchShortcut(press("O", { metaKey: false, ctrlKey: true, shiftKey: true }), platform)).toBe("add-project");
    expect(matchShortcut(press("Enter", { metaKey: false, ctrlKey: true, shiftKey: true }), platform)).toBe(
      "next-needed",
    );
    expect(matchShortcut(press("p", { metaKey: true, ctrlKey: false }), platform)).toBeNull();
    expect(matchShortcut(press("p", { metaKey: true, ctrlKey: true }), platform)).toBeNull();
    expect(matchShortcut(press("[", { metaKey: false, ctrlKey: true, altKey: true }), platform)).toBeNull();
  }
});

test("formats shortcuts per platform", () => {
  expect(formatShortcut("new-session", "darwin")).toBe("⌘N");
  expect(formatShortcut("add-project", "darwin")).toBe("⇧⌘O");
  expect(formatShortcut("next-needed", "darwin")).toBe("⇧⌘↩");

  expect(formatShortcut("new-session", "win32")).toBe("Ctrl+N");
  expect(formatShortcut("add-project", "linux")).toBe("Shift+Ctrl+O");
  expect(formatShortcut("next-needed", "win32")).toBe("Shift+Ctrl+Enter");
  expect(formatShortcutKeys("⌥↩", "win32")).toBe("Alt+Enter");
  expect(shortcutParts("⌘+", "win32")).toEqual(["Ctrl", "+"]);
  expect(shortcutParts(["⌘", "1–9"], "linux")).toEqual(["Ctrl", "1–9"]);
});
