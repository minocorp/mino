import { expect, test } from "bun:test";

import { phoneAddress, phoneLink } from "./phoneLink";

test("links carry the address the iOS scanner reads", () => {
  expect(phoneLink("100.64.0.2")).toBe("mino://add?address=100.64.0.2");
  expect(new URL(phoneLink("fd7a:115c:a1e0::2")).searchParams.get("address")).toBe("fd7a:115c:a1e0::2");
});

test("prefers the shorter IPv4 address", () => {
  expect(phoneAddress(["fd7a:115c:a1e0::2", "100.64.0.2"])).toBe("100.64.0.2");
  expect(phoneAddress(["fd7a:115c:a1e0::2"])).toBe("fd7a:115c:a1e0::2");
  expect(phoneAddress([])).toBeNull();
});
