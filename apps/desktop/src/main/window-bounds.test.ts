import { expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { loadWindow, saveWindow } from "./window-bounds";

const SCREEN = { x: 0, y: 0, width: 1440, height: 900 };
const file = () => path.join(mkdtempSync(path.join(os.tmpdir(), "mino-window-")), "window.json");

test("a window comes back where it was", () => {
  const saved = { bounds: { x: 40, y: 60, width: 1200, height: 700 }, isMaximized: false };
  const target = file();
  saveWindow(target, saved);
  expect(loadWindow(target, [SCREEN])).toEqual(saved);
});

test("a window from a screen that is gone is not restored", () => {
  const target = file();
  saveWindow(target, { bounds: { x: 3000, y: 60, width: 1200, height: 700 }, isMaximized: false });
  expect(loadWindow(target, [SCREEN])).toBeNull();
});

test("a broken file is ignored", () => {
  const target = file();
  writeFileSync(target, "{");
  expect(loadWindow(target, [SCREEN])).toBeNull();
});
