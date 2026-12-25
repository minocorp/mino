export type Environment = "development" | "production";

export interface Push {
  device: string;
  environment: Environment;
  collapse: string;
  message: string;
}

export const MAX_LENGTH = 4096;
const DEVICE = /^[0-9a-f]{1,200}$/i;
const COLLAPSE = /^[\w-]{1,64}$/;
const MESSAGE = /^[A-Za-z0-9+/]{1,3600}={0,2}$/;

export function parsePush(text: string): Push | null {
  if (text.length > MAX_LENGTH) return null;
  const { device, environment, collapse, message } = parseObject(text);
  if (environment !== "development" && environment !== "production") return null;
  if (!matches(device, DEVICE) || !matches(collapse, COLLAPSE) || !matches(message, MESSAGE)) return null;
  return { device: device.toLowerCase(), environment, collapse, message };
}

function parseObject(text: string): Record<string, unknown> {
  try {
    return Object(JSON.parse(text));
  } catch {
    return {};
  }
}

function matches(value: unknown, pattern: RegExp): value is string {
  return typeof value === "string" && pattern.test(value);
}
