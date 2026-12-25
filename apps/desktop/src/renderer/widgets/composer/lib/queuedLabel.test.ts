import { expect, test } from "bun:test";

import { queuedLabel } from "./queuedLabel";

test("uses trimmed text when present", () => {
  expect(queuedLabel({ text: "  Run tests  " })).toBe("Run tests");
  expect(
    queuedLabel({
      text: "Check screenshot",
      attachments: [{ id: "1", name: "screen.png", media_type: "image/png" }],
    }),
  ).toBe("Check screenshot");
});

test("labels attachment-only queued messages clearly", () => {
  expect(
    queuedLabel({
      text: "   ",
      attachments: [{ id: "1", name: "mockup.png", media_type: "image/png" }],
    }),
  ).toBe("mockup.png");

  expect(
    queuedLabel({
      text: "",
      attachments: [
        { id: "1", name: "a.png", media_type: "image/png" },
        { id: "2", name: "b.png", media_type: "image/png" },
      ],
    }),
  ).toBe("2 attachments");

  expect(queuedLabel({ text: "" })).toBe("");
});
