import { describe, expect, test } from "bun:test";
import { createMinoStore, formatReviewPacket, sessionKey } from "./index";

describe("@mino/state store", () => {
  test("enforces 3-session LRU eviction on hydrated transcripts", () => {
    const store = createMinoStore();
    for (let i = 1; i <= 5; i++) {
      store.getState().applyTranscript("local", `s${i}`, {
        kind: "snapshot",
        entries: [{ id: i, turn: 1, kind: "text", text: `turn ${i}` }],
        turns: [{ id: 1, started_at_ms: i * 10 }],
      });
    }
    const keys = Object.keys(store.getState().hydratedSessions);
    expect(keys.length).toBeLessThanOrEqual(3);
    expect(keys).toContain(sessionKey("local", "s5"));
  });

  test("formats inline review comments into a structured agent packet", () => {
    const store = createMinoStore();
    const key = sessionKey("local", "s1");
    store.getState().addReviewComment(key, {
      file: "src/app.ts",
      line: 42,
      side: "new",
      text: "Check null case",
    });
    const packet = formatReviewPacket(store.getState().reviewComments[key] ?? []);
    expect(packet).toContain("`src/app.ts:42`: Check null case");
  });
});
