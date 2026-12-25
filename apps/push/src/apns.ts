import type { Environment, Push } from "./push";

export interface AppleKeys {
  APNS_DEVELOPMENT_KEY: string;
  APNS_DEVELOPMENT_KEY_ID: string;
  APNS_PRODUCTION_KEY: string;
  APNS_PRODUCTION_KEY_ID: string;
}

const TOPIC = "ai.minocorp.mino";
const TEAM = "6M2785TSD2";
const DAY_SECONDS = 86_400;
const TOKEN_SECONDS = 2400;
const HOSTS: Record<Environment, string> = {
  development: "https://api.sandbox.push.apple.com",
  production: "https://api.push.apple.com",
};
const DEAD_TOKEN_REASONS = ["BadDeviceToken", "DeviceTokenNotForTopic", "ExpiredToken", "Unregistered"];

interface CachedToken {
  issuedAt: number;
  token: Promise<string>;
}

const tokens = new Map<Environment, CachedToken>();

export async function deliver(push: Push, keys: AppleKeys): Promise<number> {
  try {
    const answer = await fetch(`${HOSTS[push.environment]}/3/device/${push.device}`, {
      method: "POST",
      headers: {
        authorization: `bearer ${await providerToken(push.environment, keys)}`,
        "apns-topic": TOPIC,
        "apns-push-type": "alert",
        "apns-expiration": String(nowSeconds() + DAY_SECONDS),
        "apns-collapse-id": push.collapse,
      },
      body: JSON.stringify({
        aps: {
          alert: { title: "Mino", "loc-key": "alertsUnreadable" },
          sound: "default",
          "mutable-content": 1,
        },
        message: push.message,
      }),
    });
    return answer.ok ? 204 : await statusOf(answer);
  } catch (error) {
    console.error("apple was not reached", error);
    return 502;
  }
}

async function statusOf(answer: Response): Promise<number> {
  const { reason } = await answer.json<{ reason: string }>();
  if (DEAD_TOKEN_REASONS.includes(reason)) return 410;
  if (reason === "TooManyRequests") return 429;
  console.error("apple refused a push", answer.status, reason);
  return 502;
}

function providerToken(environment: Environment, keys: AppleKeys): Promise<string> {
  const issuedAt = Math.floor(nowSeconds() / TOKEN_SECONDS) * TOKEN_SECONDS;
  const known = tokens.get(environment);
  if (known && known.issuedAt === issuedAt) return known.token;
  const token =
    environment === "production"
      ? signToken(keys.APNS_PRODUCTION_KEY, keys.APNS_PRODUCTION_KEY_ID, issuedAt)
      : signToken(keys.APNS_DEVELOPMENT_KEY, keys.APNS_DEVELOPMENT_KEY_ID, issuedAt);
  const entry: CachedToken = { issuedAt, token };
  tokens.set(environment, entry);
  token.catch(() => {
    if (tokens.get(environment) === entry) tokens.delete(environment);
  });
  return token;
}

async function signToken(key: string, id: string, issuedAt: number): Promise<string> {
  const algorithm = { name: "ECDSA", namedCurve: "P-256", hash: "SHA-256" };
  const der = Uint8Array.from(atob(key.replaceAll(/-----[^-]+-----|\s/g, "")), (char) => char.charCodeAt(0));
  const signer = await crypto.subtle.importKey("pkcs8", der, algorithm, false, ["sign"]);
  const text = `${encodeJson({ alg: "ES256", kid: id })}.${encodeJson({ iss: TEAM, iat: issuedAt })}`;
  const signature = await crypto.subtle.sign(algorithm, signer, new TextEncoder().encode(text));
  return `${text}.${encode(String.fromCharCode(...new Uint8Array(signature)))}`;
}

function encodeJson(value: object): string {
  return encode(JSON.stringify(value));
}

function encode(binary: string): string {
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}
