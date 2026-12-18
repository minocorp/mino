import { describe, expect, it } from "vitest";

import type { KnownHost, Session } from "@mino/client";

import type { ListGroup, ListItem } from "./list";
import { GROUP_PX, ITEM_PX, heightOf, highlightAfter, rowsOf } from "./rows";

const item = (id: string): ListItem => ({
  ref: { host: "local", id },
  session: { id } as Session,
  host: { id: "local" } as KnownHost,
  project: "shop",
});

describe("rowsOf", () => {
  it("puts each named group before its sessions", () => {
    const groups: ListGroup[] = [
      { name: "Working", isOffline: false, items: [item("a")] },
      { name: "Idle", isOffline: false, items: [item("b"), item("c")] },
    ];
    expect(rowsOf(groups).map((row) => row.key)).toEqual([
      "group/Working",
      "local/a",
      "group/Idle",
      "local/b",
      "local/c",
    ]);
  });

  it("lists sessions alone when nothing is grouped", () => {
    const rows = rowsOf([{ name: "", isOffline: false, items: [item("a")] }]);
    expect(rows.map(heightOf)).toEqual([ITEM_PX]);
    expect(heightOf(rowsOf([{ name: "Idle", isOffline: false, items: [] }])[0])).toBe(GROUP_PX);
  });
});

describe("highlightAfter", () => {
  const rows = rowsOf([
    { name: "Working", isOffline: false, items: [item("a")] },
    { name: "Idle", isOffline: false, items: [item("b"), item("c")] },
  ]);

  it("starts at the first session and skips group titles", () => {
    expect(highlightAfter(rows, null, 1)).toBe("local/a");
    expect(highlightAfter(rows, "local/a", 1)).toBe("local/b");
  });

  it("stops at either end", () => {
    expect(highlightAfter(rows, "local/c", 1)).toBe("local/c");
    expect(highlightAfter(rows, "local/a", -1)).toBe("local/a");
  });

  it("has nothing to highlight in an empty list", () => {
    expect(highlightAfter([], null, 1)).toBeNull();
  });
});
