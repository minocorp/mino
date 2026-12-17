import { isRecord } from "../jsonrpc";

import type { Endpoint, Event, SubscribeResult } from "./generated";

export type TailnetEndpoint = Extract<Endpoint, { kind: "tailnet" }>;

export function isTailnetEndpoint(endpoint: Endpoint): endpoint is TailnetEndpoint {
  return endpoint.kind === "tailnet";
}

export function isSubscribeResult(value: unknown): value is SubscribeResult {
  return isRecord(value) && typeof value.subscription === "number" && "value" in value;
}

export function isEvent(value: unknown): value is Event {
  return isRecord(value) && typeof value.subscription === "number" && "value" in value;
}
