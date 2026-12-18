import { describe, expect, it } from "vitest";

import { Store, type Schedule } from "./store";

describe("Store", () => {
  it("tells listeners about each change right away by default", () => {
    const store = new Store(0);
    const seen: number[] = [];
    store.subscribe(() => seen.push(store.get()));
    store.set(1);
    store.set(2);
    expect(seen).toEqual([1, 2]);
  });

  it("tells listeners once per scheduled flush while still reading the latest value", () => {
    const flushes: (() => void)[] = [];
    const schedule: Schedule = (flush) => flushes.push(flush);
    const store = new Store(0, schedule);
    const seen: number[] = [];
    store.subscribe(() => seen.push(store.get()));
    store.set(1);
    store.set(2);
    store.set(3);
    expect(store.get()).toBe(3);
    expect(seen).toEqual([]);
    expect(flushes).toHaveLength(1);
    flushes[0]();
    expect(seen).toEqual([3]);
  });
});
