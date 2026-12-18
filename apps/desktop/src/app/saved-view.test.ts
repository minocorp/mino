import { beforeEach, describe, expect, it } from "vitest";

import { saveView, savedView } from "./saved-view";

const memory = new Map<string, string>();

beforeEach(() => {
  memory.clear();
  Object.assign(globalThis, {
    localStorage: {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => memory.set(key, value),
    },
  });
});

describe("savedView", () => {
  it("comes back as it was saved", () => {
    saveView({ kind: "session", session: { host: "local", id: "s1" } });
    expect(savedView()).toEqual({ kind: "session", session: { host: "local", id: "s1" } });
  });

  it("starts a new session when nothing usable was saved", () => {
    memory.set("mino-view", "{\"kind\":\"session\"}");
    expect(savedView()).toEqual({ kind: "new" });
    memory.set("mino-view", "not json");
    expect(savedView()).toEqual({ kind: "new" });
  });
});
