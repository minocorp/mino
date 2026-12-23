import { expect, test } from "bun:test";

import { toPreviewUrl } from "./previewUrl";

test("accepts local addresses with or without a scheme", () => {
  expect(toPreviewUrl(" localhost:3000/docs ")).toBe("http://localhost:3000/docs");
  expect(toPreviewUrl("https://127.0.0.1:8443")).toBe("https://127.0.0.1:8443/");
});

test("rejects other addresses", () => {
  expect(toPreviewUrl("example.com")).toBeNull();
  expect(toPreviewUrl("file:///etc/hosts")).toBeNull();
  expect(toPreviewUrl("")).toBeNull();
});
