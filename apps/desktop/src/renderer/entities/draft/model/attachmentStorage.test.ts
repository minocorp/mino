import { beforeEach, expect, test } from "bun:test";

import { persistAttachments } from "./attachmentStorage";
import { addPendingAttachments, attachmentStore, clearAttachments, getAttachments } from "./attachments";

const KEY = "mino-desktop-attachments-v1";
const DAY_MS = 24 * 60 * 60 * 1000;

function memoryStorage(saved: unknown = {}): Storage {
  const values = new Map([[KEY, JSON.stringify(saved)]]);
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  } as unknown as Storage;
}

const file = (id: string) => ({ id, name: `${id}.png`, media_type: "image/png" });
const saved = (id: string, ageMs = 0) => ({ uploaded: file(id), uploadedAtMs: Date.now() - ageMs });
const pending = (id: string, isUploaded: boolean) => ({
  id: `local-${id}`,
  name: `${id}.png`,
  previewUrl: null,
  uploaded: isUploaded ? file(id) : null,
});
const names = (key: string) => getAttachments(key).map(({ name }) => name);

beforeEach(() => attachmentStore.setState({}, true));

test("uploaded files come back after a restart, unfinished ones do not", () => {
  const storage = memoryStorage();
  persistAttachments(storage);
  addPendingAttachments("s1", [pending("a", true), pending("b", false)]);

  attachmentStore.setState({}, true);
  persistAttachments(memoryStorage(JSON.parse(storage.getItem(KEY) ?? "{}")));
  expect(names("s1")).toEqual(["a.png"]);
});

test("files the daemon no longer keeps are left out", () => {
  persistAttachments(memoryStorage({ s1: [saved("old", 14 * DAY_MS), saved("new", DAY_MS)] }));
  expect(names("s1")).toEqual(["new.png"]);
});

test("sending clears what was saved", () => {
  const storage = memoryStorage({ s1: [saved("a")], s2: [saved("b")] });
  persistAttachments(storage);
  clearAttachments("s1");
  expect(Object.keys(JSON.parse(storage.getItem(KEY) ?? ""))).toEqual(["s2"]);
});

test("another window's change is taken over without losing an upload in progress", () => {
  const storage = memoryStorage({ s1: [saved("a")] });
  const handleStorage = persistAttachments(storage);
  addPendingAttachments("s1", [pending("b", false)]);
  storage.setItem(KEY, JSON.stringify({ s1: [saved("c")] }));
  handleStorage({ key: KEY });
  expect(names("s1")).toEqual(["c.png", "b.png"]);
});

test("a broken save is ignored", () => {
  const storage = memoryStorage();
  storage.setItem(KEY, "{");
  persistAttachments(storage);
  expect(attachmentStore.getState()).toEqual({});
});
