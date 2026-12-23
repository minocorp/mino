import { expect, test } from "bun:test";

import { addPendingAttachments, getAttachments } from "./attachments";

globalThis.window ??= { localStorage: { getItem: () => null, setItem: () => {} }, addEventListener: () => {} } as never;
const { giveBackDraft } = await import("./giveBackDraft");
const { minoStore } = await import("@/shared/model/store");

test("returns both the text and its attachments ahead of what is being written", () => {
  const image = { id: "up-1", name: "shot.png", media_type: "image/png" };
  minoStore.getState().setDraft("s1", { text: "next" });
  addPendingAttachments("s1", [{ id: "local", name: "notes.txt", previewUrl: null, uploaded: null }]);

  giveBackDraft("s1", { text: "stopped", attachments: [image] });

  expect(minoStore.getState().drafts.s1?.text).toBe("stopped\n\nnext");
  expect(getAttachments("s1").map(({ name }) => name)).toEqual(["shot.png", "notes.txt"]);
  expect(getAttachments("s1")[0]?.uploaded).toEqual(image);
});

test("leaves the draft alone when nothing comes back", () => {
  giveBackDraft("s2", { text: "", attachments: [] });
  expect(minoStore.getState().drafts.s2).toBeUndefined();
});
