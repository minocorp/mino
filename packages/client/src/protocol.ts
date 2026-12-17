import { isRecord } from "./jsonrpc";

export const REVISION = 1;

export type Peer = {
  name: string;
  version: string;
};

export type InitializeResult = {
  revision: number;
  daemon: Peer;
};

export type Topic = "daemon";

export type SubscribeResult = {
  subscription: number;
  value: unknown;
};

export type Event = {
  subscription: number;
  value: unknown;
};

export type TailscaleState = "off" | "serving" | "unavailable" | (string & {});

export type TailscaleStatus = {
  state: TailscaleState;
  owners: string[];
  addresses?: string[];
  error?: string;
};

export type Status = {
  version: string;
  pid: number;
  started_at_secs: number;
  clients: number;
  tailscale: TailscaleStatus;
};

export type TailnetEndpoint = {
  kind: "tailnet";
  address: string;
};

export type HostEndpoint = TailnetEndpoint | { kind: string };

export type Host = {
  node: string;
  name: string;
  os: string;
  self: boolean;
  endpoints: HostEndpoint[];
};

export function isTailnetEndpoint(endpoint: HostEndpoint): endpoint is TailnetEndpoint {
  return endpoint.kind === "tailnet" && "address" in endpoint && typeof endpoint.address === "string";
}

export function isSubscribeResult(value: unknown): value is SubscribeResult {
  return isRecord(value) && typeof value.subscription === "number" && "value" in value;
}

export function isEvent(value: unknown): value is Event {
  return isRecord(value) && typeof value.subscription === "number" && "value" in value;
}
