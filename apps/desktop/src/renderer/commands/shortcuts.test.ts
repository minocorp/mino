import { expect, test } from "bun:test";

import { matchShortcut } from "./shortcuts";

const press = (key: string, shiftKey = false) => ({ key, metaKey: true, ctrlKey: false, shiftKey });

test("matches a command by its printed keys", () => {
  expect(matchShortcut(press("k"))).toBe("open-search");
  expect(matchShortcut(press("["))).toBe("nav-back");
  expect(matchShortcut(press("Enter", true))).toBe("next-needed");
});

test("keeps shifted shortcuts apart", () => {
  expect(matchShortcut(press("O", true))).toBe("add-project");
  expect(matchShortcut(press("o"))).toBeNull();
  expect(matchShortcut(press("N", true))).toBeNull();
});

test("ignores plain typing", () => {
  expect(matchShortcut({ key: "k", metaKey: false, ctrlKey: false, shiftKey: false })).toBeNull();
});

test("opens sessions by number and leaves the screenshot keys alone", () => {
  expect(matchShortcut(press("1"))).toBe("open-session-1");
  expect(matchShortcut(press("9"))).toBe("open-session-9");
  expect(matchShortcut(press("0"))).toBeNull();
  expect(matchShortcut(press("3", true))).toBeNull();
});
