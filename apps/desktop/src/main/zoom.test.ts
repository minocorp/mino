import { expect, test } from "bun:test";

import { nextZoom, windowButtonPosition } from "./zoom";

test("zooming moves one step at a time and stops at both ends", () => {
  expect(nextZoom(1, "in")).toBe(1.1);
  expect(nextZoom(1, "out")).toBe(0.9);
  expect(nextZoom(2, "in")).toBe(2);
  expect(nextZoom(0.8, "out")).toBe(0.8);
  expect(nextZoom(1.75, "reset")).toBe(1);
});

test("a factor between two steps moves on from the nearest one", () => {
  expect(nextZoom(1.2500000477, "in")).toBe(1.5);
  expect(nextZoom(1.3, "out")).toBe(1.1);
});

test("the window buttons stay in the middle of the top bar", () => {
  expect(windowButtonPosition(1)).toEqual({ x: 14, y: 17 });
  expect(windowButtonPosition(2)).toEqual({ x: 14, y: 39 });
});
