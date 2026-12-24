import { afterEach, beforeAll, beforeEach, expect, setSystemTime, spyOn, test } from "bun:test";

import worker from "./index";

type Env = Parameters<typeof worker.fetch>[1];

const PUSH = { device: "ab12", environment: "production", collapse: "c0-_", message: "c2VhbGVk" };

let publicKey: CryptoKey;
let env: Env;
const limited = new Set<string>();
const apple = spyOn(globalThis, "fetch");
const errors = spyOn(console, "error");

beforeAll(async () => {
  const algorithm = { name: "ECDSA", namedCurve: "P-256" };
  const pair = await crypto.subtle.generateKey(algorithm, true, ["sign", "verify"]);
  const der = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
  const pem = `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...der))}\n-----END PRIVATE KEY-----\n`;
  const limit = { limit: async ({ key }: { key: string }) => ({ success: !limited.has(key) }) };
  publicKey = pair.publicKey;
  env = {
    ADDRESS_LIMIT: limit,
    DEVICE_LIMIT: limit,
    APNS_DEVELOPMENT_KEY: pem,
    APNS_DEVELOPMENT_KEY_ID: "DEV",
    APNS_PRODUCTION_KEY: pem,
    APNS_PRODUCTION_KEY_ID: "PROD",
  };
});

beforeEach(() => {
  errors.mockReset();
  answer(200);
});

afterEach(() => {
  limited.clear();
  setSystemTime();
});

function answer(status: number, reason?: string) {
  apple.mockReset();
  apple.mockImplementation((async () => Response.json(reason ? { reason } : {}, { status })) as unknown as typeof fetch);
}

async function send(body: unknown, path = "/v1/push", method = "POST"): Promise<number> {
  const request = new Request(`https://push.test${path}`, {
    method,
    headers: { "cf-connecting-ip": "192.0.2.1" },
    body: method === "POST" ? JSON.stringify(body) : null,
  });
  return (await worker.fetch(request as Parameters<typeof worker.fetch>[0], env)).status;
}

function sent() {
  const [url, init] = apple.mock.calls[0] as unknown as [string, { headers: Record<string, string>; body: string }];
  return { url, headers: init.headers, body: JSON.parse(init.body) };
}

function decode(part: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(part.replaceAll("-", "+").replaceAll("_", "/")), (char) => char.charCodeAt(0));
}

test("a push reaches apple with the sealed message", async () => {
  expect(await send(PUSH)).toBe(204);
  const { url, headers, body } = sent();
  expect(url).toBe("https://api.push.apple.com/3/device/ab12");
  expect(headers["apns-topic"]).toBe("ai.minocorp.mino");
  expect(headers["apns-collapse-id"]).toBe("c0-_");
  expect(body.message).toBe("c2VhbGVk");
  expect(body.aps["mutable-content"]).toBe(1);
});

test("development phones go to the sandbox with their own key", async () => {
  expect(await send({ ...PUSH, environment: "development" })).toBe(204);
  const { url, headers } = sent();
  expect(url).toStartWith("https://api.sandbox.push.apple.com/");
  const [head] = headers.authorization.replace("bearer ", "").split(".");
  expect(JSON.parse(new TextDecoder().decode(decode(head)))).toEqual({ alg: "ES256", kid: "DEV" });
});

test("the token is signed by the key and reused until it is 40 minutes old", async () => {
  const tokens: string[] = [];
  for (const time of ["10:00", "10:39", "10:40"]) {
    setSystemTime(new Date(`2030-01-01T${time}:00Z`));
    answer(200);
    await send(PUSH);
    tokens.push(sent().headers.authorization.replace("bearer ", ""));
  }
  expect(tokens[1]).toBe(tokens[0]);
  expect(tokens[2]).not.toBe(tokens[0]);
  const [head, claims, signature] = tokens[0].split(".");
  const algorithm = { name: "ECDSA", hash: "SHA-256" };
  const text = new TextEncoder().encode(`${head}.${claims}`);
  expect(await crypto.subtle.verify(algorithm, publicKey, decode(signature), text)).toBe(true);
  expect(JSON.parse(new TextDecoder().decode(decode(claims)))).toEqual({
    iss: "6M2785TSD2",
    iat: Date.UTC(2030, 0, 1, 10) / 1000,
  });
});

test("the sender learns whether the phone is gone or to try later", async () => {
  const cases: [number, string, number][] = [
    [410, "Unregistered", 410],
    [400, "BadDeviceToken", 410],
    [429, "TooManyRequests", 429],
    [429, "TooManyProviderTokenUpdates", 502],
    [403, "InvalidProviderToken", 502],
    [503, "Shutdown", 502],
  ];
  for (const [status, reason, expected] of cases) {
    answer(status, reason);
    expect(await send(PUSH)).toBe(expected);
  }
  apple.mockRejectedValue(new Error("no route"));
  expect(await send(PUSH)).toBe(502);
});

test("nothing about the phone or the message is logged", async () => {
  answer(403, "InvalidProviderToken");
  await send(PUSH);
  expect(errors).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(errors.mock.calls)).not.toMatch(/ab12|c2VhbGVk|192\.0\.2\.1/);
});

test("busy addresses and phones are held back before apple", async () => {
  for (const key of ["192.0.2.1", "ab12"]) {
    limited.clear();
    limited.add(key);
    expect(await send(PUSH)).toBe(429);
  }
  expect(apple).not.toHaveBeenCalled();
});

test("anything but a well-formed push is refused", async () => {
  const malformed = [
    null,
    "text",
    { ...PUSH, device: "../../1" },
    { ...PUSH, environment: "staging" },
    { ...PUSH, collapse: "c".repeat(65) },
    { ...PUSH, message: "not base64!" },
    { ...PUSH, message: "a".repeat(5000) },
  ];
  for (const body of malformed) expect(await send(body)).toBe(400);
  expect(await send(PUSH, "/")).toBe(404);
  expect(await send(PUSH, "/v1/push", "GET")).toBe(404);
  expect(apple).not.toHaveBeenCalled();
});

test("the largest push fits in what apple accepts", async () => {
  await send({ ...PUSH, message: "a".repeat(3600) });
  expect(JSON.stringify(sent().body).length).toBeLessThanOrEqual(4096);
});
