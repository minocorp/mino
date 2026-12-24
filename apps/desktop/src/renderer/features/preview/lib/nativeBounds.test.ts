import { expect, test } from "bun:test";

import { nativeBounds } from "./nativeBounds";

const BOX = { left: 458.5, top: 80, width: 460, height: 400 };

test("the native view follows the zoom of the window", () => {
  expect(nativeBounds(BOX, { zoom: 1, viewport: "desktop" })).toEqual({ x: 459, y: 80, width: 460, height: 400 });
  expect(nativeBounds(BOX, { zoom: 1.5, viewport: "desktop" })).toEqual({ x: 688, y: 120, width: 690, height: 600 });
});

test("the mobile width stays 390 points at any zoom and is centered", () => {
  const { x, width } = nativeBounds(BOX, { zoom: 2, viewport: "mobile" });
  expect(width).toBe(390);
  expect(x).toBe(917 + (920 - 390) / 2);
});
