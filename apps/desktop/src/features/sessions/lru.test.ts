import { describe, expect, it } from "vitest";

import { Lru } from "./lru";

describe("Lru", () => {
  it("forgets the value used longest ago", () => {
    const forgotten: string[] = [];
    const lru = new Lru<string, string>(2, (value) => forgotten.push(value));
    lru.set("a", "A");
    lru.set("b", "B");
    lru.get("a");
    lru.set("c", "C");
    expect(lru.get("b")).toBeUndefined();
    expect(lru.get("a")).toBe("A");
    expect(forgotten).toEqual(["B"]);
  });

  it("lets go of a value it replaces", () => {
    const forgotten: string[] = [];
    const lru = new Lru<string, string>(2, (value) => forgotten.push(value));
    lru.set("a", "A");
    lru.set("a", "A2");
    expect(forgotten).toEqual(["A"]);
    expect(lru.get("a")).toBe("A2");
  });
});
