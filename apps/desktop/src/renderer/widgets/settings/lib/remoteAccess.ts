import type { TailscaleStatus } from "@mino/proto";

import { phoneAddress } from "./phoneLink";

export interface RemoteAccessProblem {
  message: string;
  fix?: "install" | "open";
}

export interface RemoteAccess {
  isOn: boolean;
  detail: string;
  address: string | null;
  problem: RemoteAccessProblem | null;
}

export function remoteAccessOf(tailscale: TailscaleStatus | null, enableError: string | null): RemoteAccess {
  const isOn = tailscale !== null && tailscale.state !== "off";
  const isServing = tailscale?.state === "serving";
  const error = isOn ? tailscale.error : enableError;
  return {
    isOn,
    detail: isServing ? "Accepting connections on your tailnet" : "Reach this computer over Tailscale",
    address: isServing ? phoneAddress(tailscale.addresses ?? []) : null,
    problem: error ? describeProblem(error) : null,
  };
}

function describeProblem(error: string): RemoteAccessProblem {
  if (error.includes("tailscale is not installed")) {
    return { message: "Tailscale isn’t installed on this computer.", fix: "install" };
  }
  if (error.includes("(NeedsLogin)")) return { message: "Tailscale isn’t logged in.", fix: "open" };
  if (/tailscale is not running|failed to connect to local tailscale/i.test(error)) {
    return { message: "Tailscale is turned off.", fix: "open" };
  }
  if (error.includes("invalid tailscale")) {
    return { message: "Tailscale gave an answer Mino can’t read. See the logs." };
  }
  return { message: error };
}
