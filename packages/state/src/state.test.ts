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

  test("walks back through opened files to the list", () => {
    const store = createMinoStore();
    const { navigate, openFile, leaveFile, showFileList } = store.getState();
    const filesTab = () => store.getState().panelTabs.find((tab) => tab.kind === "files");
    navigate({ kind: "session", host: "local", sessionId: "s1" });

    showFileList("cart");
    openFile({ path: "a.ts", line: null });
    openFile({ path: "b.ts", line: 3 });
    openFile({ path: "b.ts", line: 9 });
    expect(store.getState().activePanelTabId).toBe("files");
    expect(filesTab()?.fileTrail).toEqual([
      { path: "a.ts", line: null },
      { path: "b.ts", line: 9 },
    ]);

    leaveFile();
    leaveFile();
    expect(filesTab()).toMatchObject({ fileTrail: [], fileQuery: "cart" });
  });

  test("keeps the open file of each session", () => {
    const store = createMinoStore();
    const { navigate, openFile } = store.getState();
    navigate({ kind: "session", host: "local", sessionId: "s1" });
    openFile({ path: "a.ts", line: null });
    navigate({ kind: "session", host: "local", sessionId: "s2" });
    expect(store.getState().panelTabs.some((tab) => tab.kind === "files")).toBe(false);
    navigate({ kind: "session", host: "local", sessionId: "s1" });
    expect(store.getState().panelTabs.find((tab) => tab.kind === "files")?.fileTrail).toHaveLength(1);
  });

  test("goBack and goForward restore diffTurnFilter and diffFocusPath per session", () => {
    const store = createMinoStore();
    const { navigate, goBack, goForward, focusDiffFile } = store.getState();

    navigate({ kind: "session", host: "local", sessionId: "s1" });
    focusDiffFile("src/a.ts", 2);
    expect(store.getState().diffTurnFilter).toBe(2);
    expect(store.getState().diffFocusPath).toBe("src/a.ts");

    navigate({ kind: "session", host: "local", sessionId: "s2" });
    expect(store.getState().diffTurnFilter).toBeNull();
    expect(store.getState().diffFocusPath).toBeNull();
    focusDiffFile("src/b.ts", 5);
    expect(store.getState().diffTurnFilter).toBe(5);
    expect(store.getState().diffFocusPath).toBe("src/b.ts");

    goBack();
    expect(store.getState().route).toEqual({ kind: "session", host: "local", sessionId: "s1" });
    expect(store.getState().diffTurnFilter).toBe(2);
    expect(store.getState().diffFocusPath).toBe("src/a.ts");

    goBack();
    expect(store.getState().route).toEqual({ kind: "newSession" });
    expect(store.getState().diffTurnFilter).toBeNull();
    expect(store.getState().diffFocusPath).toBeNull();

    goForward();
    expect(store.getState().route).toEqual({ kind: "session", host: "local", sessionId: "s1" });
    expect(store.getState().diffTurnFilter).toBe(2);
    expect(store.getState().diffFocusPath).toBe("src/a.ts");

    goForward();
    expect(store.getState().route).toEqual({ kind: "session", host: "local", sessionId: "s2" });
    expect(store.getState().diffTurnFilter).toBe(5);
    expect(store.getState().diffFocusPath).toBe("src/b.ts");
  });
});
