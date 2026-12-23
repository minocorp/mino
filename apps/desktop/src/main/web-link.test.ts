import { expect, test } from "bun:test";

import { isWebLink } from "./web-link";

test("opens web and mail links only", () => {
  expect(isWebLink("https://example.com/docs")).toBe(true);
  expect(isWebLink("http://localhost:3000")).toBe(true);
  expect(isWebLink("mailto:hello@example.com")).toBe(true);
  expect(isWebLink("file:///etc/passwd")).toBe(false);
  expect(isWebLink("javascript:alert(1)")).toBe(false);
  expect(isWebLink("docs/readme.md")).toBe(false);
});
