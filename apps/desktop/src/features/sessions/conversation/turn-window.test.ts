import { describe, expect, it } from "vitest";

import { sumOf, tailWindow, windowAround } from "./turn-window";

describe("windowAround", () => {
  const heights = [100, 100, 100, 100, 100, 100, 100, 100, 100, 100];

  it("keeps the turns on screen and the overscan around them", () => {
    expect(windowAround(heights, 400, 200, 100)).toEqual({ start: 3, end: 7 });
  });

  it("stops at either end", () => {
    expect(windowAround(heights, 0, 200, 100)).toEqual({ start: 0, end: 3 });
    expect(windowAround(heights, 900, 200, 100)).toEqual({ start: 8, end: 10 });
  });

  it("keeps the last turn when the view is past the content", () => {
    expect(windowAround(heights, 5000, 200, 100)).toEqual({ start: 9, end: 10 });
  });
});

describe("tailWindow", () => {
  it("keeps the latest turns that fit the budget", () => {
    expect(tailWindow([50, 50, 50, 50], 120)).toEqual({ start: 2, end: 4 });
  });

  it("always keeps the last turn", () => {
    expect(tailWindow([50, 500], 120)).toEqual({ start: 1, end: 2 });
  });
});

describe("sumOf", () => {
  it("adds the heights in a range", () => {
    expect(sumOf([10, 20, 30], 1, 3)).toBe(50);
  });
});
