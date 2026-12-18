import { describe, expect, it } from "vitest";

import { savedDrafts } from "./saved-drafts";
import type { ComposerDraft, DraftFile } from "./workspace";

const uploaded: DraftFile = {
  key: "a",
  name: "a.png",
  mediaType: "image/png",
  content: { kind: "uploaded", host: "local", attachment: { id: "a", name: "a.png", media_type: "image/png" } },
};
const picked: DraftFile = {
  key: "b",
  name: "b.png",
  mediaType: "image/png",
  content: { kind: "picked", file: new File([], "b.png") },
};
const draft = (change: Partial<ComposerDraft>): ComposerDraft => ({ text: "", files: [], choice: null, ...change });

describe("savedDrafts", () => {
  it("keeps text and uploaded files", () => {
    expect(savedDrafts({ one: draft({ text: "hi", files: [uploaded, picked] }) })).toEqual({
      one: draft({ text: "hi", files: [uploaded] }),
    });
  });

  it("leaves out drafts with nothing in them", () => {
    expect(savedDrafts({ one: draft({ text: "  ", files: [picked] }) })).toEqual({});
  });
});
