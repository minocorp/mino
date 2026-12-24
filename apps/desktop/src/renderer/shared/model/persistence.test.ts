import { expect, test } from "bun:test";
import { createMinoStore } from "@mino/state";

import { persistStore } from "./persistence";

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const items = new Map(Object.entries(initial));
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (index) => [...items.keys()][index] ?? null,
    removeItem: (key) => void items.delete(key),
    setItem: (key, value) => void items.set(key, value),
  };
}

test("restores saved preferences and keeps defaults for missing ones", () => {
  const store = createMinoStore();
  const { sidebarWidth } = store.getState();
  persistStore(store, memoryStorage({ "mino-desktop-prefs-v2": JSON.stringify({ theme: "light", density: null }) }));
  expect(store.getState().theme).toBe("light");
  expect(store.getState().density).toBe("summary");
  expect(store.getState().sidebarWidth).toBe(sidebarWidth);
});

test("moves the former default widths to the new ones and keeps chosen widths", () => {
  const restore = (widths: object) => {
    const store = createMinoStore();
    const former = JSON.stringify({ theme: "light", ...widths });
    persistStore(store, memoryStorage({ "mino-desktop-prefs-v1": former }));
    return store.getState();
  };
  const { sidebarWidth, panelWidth } = createMinoStore().getState();
  expect(restore({ sidebarWidth: 240, panelWidth: 420 })).toMatchObject({ theme: "light", sidebarWidth, panelWidth });
  expect(restore({ sidebarWidth: 300, panelWidth: 600 })).toMatchObject({ sidebarWidth: 300, panelWidth: 600 });
  expect(restore({ sidebarWidth: 212, panelWidth: 280 })).toMatchObject({ sidebarWidth: 232, panelWidth: 320 });
});

test("ignores corrupt storage", () => {
  const store = createMinoStore();
  persistStore(store, memoryStorage({ "mino-desktop-prefs-v2": "{" }));
  expect(store.getState().theme).toBe("system");
});

test("saves preferences without session data", () => {
  const store = createMinoStore();
  const storage = memoryStorage();
  persistStore(store, storage);
  store.getState().setTheme("dark");
  const saved = JSON.parse(storage.getItem("mino-desktop-prefs-v2") ?? "{}");
  expect(saved.theme).toBe("dark");
  expect(saved).not.toHaveProperty("hosts");
});

test("saves a draft at once when asked", () => {
  const store = createMinoStore();
  const storage = memoryStorage();
  const { saveDrafts } = persistStore(store, storage);
  store.getState().setDraft("s1", { text: "half written" });
  saveDrafts();
  expect(JSON.parse(storage.getItem("mino-desktop-drafts-v1") ?? "{}").s1.text).toBe("half written");
});

test("two windows keep each other's drafts", () => {
  const storage = memoryStorage();
  const [first, second] = [createMinoStore(), createMinoStore()];
  const firstDrafts = persistStore(first, storage);
  const secondDrafts = persistStore(second, storage);

  first.getState().setDraft("s1", { text: "one" });
  firstDrafts.saveDrafts();
  second.getState().setDraft("s2", { text: "two" });
  secondDrafts.saveDrafts();
  expect(Object.keys(JSON.parse(storage.getItem("mino-desktop-drafts-v1") ?? "{}"))).toEqual(["s1", "s2"]);

  secondDrafts.handleStorage({ key: "mino-desktop-drafts-v1" });
  expect(second.getState().drafts.s1.text).toBe("one");
  first.getState().clearDraft("s1");
  firstDrafts.saveDrafts();
  secondDrafts.handleStorage({ key: "mino-desktop-drafts-v1" });
  expect(Object.keys(second.getState().drafts)).toEqual(["s2"]);
});

test("a draft being written is not replaced by another window", () => {
  const storage = memoryStorage();
  const store = createMinoStore();
  const { handleStorage } = persistStore(store, storage);
  store.getState().setDraft("s1", { text: "mine" });
  storage.setItem("mino-desktop-drafts-v1", JSON.stringify({ s1: { text: "theirs" } }));
  handleStorage({ key: "mino-desktop-drafts-v1" });
  expect(store.getState().drafts.s1.text).toBe("mine");
});
