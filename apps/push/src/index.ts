import { type AppleKeys, deliver } from "./apns";
import { MAX_LENGTH, parsePush } from "./push";

interface Env extends AppleKeys {
  ADDRESS_LIMIT: RateLimit;
  DEVICE_LIMIT: RateLimit;
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (request.method !== "POST" || pathname !== "/v1/push") return reply(404);
    const address = request.headers.get("cf-connecting-ip") ?? "";
    if (!(await env.ADDRESS_LIMIT.limit({ key: address })).success) return reply(429);
    const body = await readBody(request);
    if (body === null) return reply(400);
    const push = parsePush(body);
    if (!push) return reply(400);
    if (!(await env.DEVICE_LIMIT.limit({ key: push.device })).success) return reply(429);
    return reply(await deliver(push, env));
  },
} satisfies ExportedHandler<Env>;

async function readBody(request: Request): Promise<string | null> {
  const lengthHeader = request.headers.get("content-length");
  if (lengthHeader !== null && Number(lengthHeader) > MAX_LENGTH) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_LENGTH) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

function reply(status: number): Response {
  return new Response(null, { status });
}
