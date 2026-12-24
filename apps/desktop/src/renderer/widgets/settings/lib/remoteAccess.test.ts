import { expect, test } from "bun:test";
import type { TailscaleStatus } from "@mino/proto";

import { remoteAccessOf } from "./remoteAccess";

const off: TailscaleStatus = { state: "off", owners: [], addresses: [] };
const serving: TailscaleStatus = {
  state: "serving",
  owners: ["me@example.com"],
  addresses: ["fd7a:115c:a1e0::1", "100.64.0.1"],
};
const unavailable = (error: string): TailscaleStatus => ({
  state: "unavailable",
  owners: ["me@example.com"],
  addresses: [],
  error,
});
const problemOf = (error: string) => remoteAccessOf(unavailable(error), null).problem;

test("is off until the daemon says otherwise", () => {
  expect(remoteAccessOf(null, null).isOn).toBe(false);
  expect(remoteAccessOf(off, null)).toMatchObject({ isOn: false, address: null, problem: null });
});

test("offers a phone the address it is serving on", () => {
  expect(remoteAccessOf(serving, null)).toMatchObject({ isOn: true, address: "100.64.0.1", problem: null });
});

test("stays on and says why while it cannot serve", () => {
  expect(remoteAccessOf(unavailable("the port is taken"), null)).toMatchObject({
    isOn: true,
    address: null,
    problem: { message: "the port is taken" },
  });
});

test("shows why it could not be turned on until it is on", () => {
  const error = "tailscale is not installed";
  expect(remoteAccessOf(off, error).problem?.fix).toBe("install");
  expect(remoteAccessOf(serving, error).problem).toBeNull();
});

test("a Tailscale problem says what is wrong and offers a way out", () => {
  expect(problemOf("tailscale is not running (Stopped)")).toEqual({ message: "Tailscale is turned off.", fix: "open" });
  expect(problemOf("tailscale is not running (NeedsLogin)")).toEqual({
    message: "Tailscale isn’t logged in.",
    fix: "open",
  });
  expect(problemOf("tailscale status --json failed: failed to connect to local Tailscale service")?.fix).toBe("open");
});
