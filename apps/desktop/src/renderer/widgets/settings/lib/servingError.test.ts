import { expect, test } from "bun:test";

import { describeServingError } from "./servingError";

test("a Tailscale problem says what to do and offers it", () => {
  expect(describeServingError("tailscale is not installed").fix).toBe("install");
  expect(describeServingError("tailscale is not running (Stopped)")).toEqual({
    message: "Turn Tailscale on, then try again.",
    fix: "open",
  });
  expect(describeServingError("tailscale is not running (NeedsLogin)")).toEqual({
    message: "Log in to Tailscale, then try again.",
    fix: "open",
  });
  expect(
    describeServingError("tailscale status --json failed: failed to connect to local Tailscale service").fix,
  ).toBe("open");
});

test("an unknown problem is shown as it is", () => {
  expect(describeServingError("the port is taken")).toEqual({ message: "the port is taken" });
});
