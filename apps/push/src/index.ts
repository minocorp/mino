import { type AppleKeys, deliver } from "./apns";
import { parsePush } from "./push";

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
    const push = parsePush(await request.text());
    if (!push) return reply(400);
    if (!(await env.DEVICE_LIMIT.limit({ key: push.device })).success) return reply(429);
    return reply(await deliver(push, env));
  },
} satisfies ExportedHandler<Env>;

function reply(status: number): Response {
  return new Response(null, { status });
}
