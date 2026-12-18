import { describe, expect, it } from "vitest";

import { coverOf } from "./cover";

describe("coverOf", () => {
  it("takes the middle square of a wide image", () => {
    expect(coverOf(400, 200)).toEqual({ x: 100, y: 0, size: 200 });
  });

  it("takes the middle square of a tall image", () => {
    expect(coverOf(100, 300)).toEqual({ x: 0, y: 100, size: 100 });
  });
});
