import { MARK_DOT, MARK_PATH } from "@/lib/mark";

import { nearestOn, outlineOf, type Point } from "./outline";

export type Mode = "run" | "wait" | "home" | "gone";

export interface Body extends Point {
  id: string;
  mode: Mode;
  vx: number;
  vy: number;
  r: number;
  angle: number;
  direction: 1 | -1;
  pace: number;
  lostFor: number;
  hopsAt: number;
  hand: Point | null;
}

export interface Bounds {
  left: number;
  right: number;
  top: number;
  floor: number;
}

export const RUNNER = 29;

const STEP = 1 / 240;
const GRAVITY = 1150;
const GAP = 8;
const BOUNCE = 0.42;
const TOP_SPEED = 1900;
const OUTLINE = outlineOf(MARK_PATH);
const LEFT_HILL = { x: 446, y: 448.8 };
const RIGHT_HILL = { x: 692, y: 448.9 };
const VALLEY = 567;
const LEFT_TURN = 350;
const SHOULDER = 738;
const CUP = 850;
const DEFAULT_BOUNDS: Bounds = { left: 230, right: 1010, top: 0, floor: 800 };

export function createBody(id: string, index: number, mode: Mode): Body {
  const x = [LEFT_HILL.x, RIGHT_HILL.x, VALLEY][index % 3]!;
  const isHome = mode === "home";
  return {
    id,
    mode,
    x: isHome ? MARK_DOT.x : x,
    y: isHome ? MARK_DOT.y : restingHeight(x),
    vx: 0,
    vy: 0,
    r: radiusFor(mode),
    angle: 0,
    direction: index % 2 === 0 ? 1 : -1,
    pace: 172 + (index % 3) * 34,
    lostFor: 0,
    hopsAt: Number.POSITIVE_INFINITY,
    hand: null,
  };
}

export function radiusFor(mode: Mode): number {
  if (mode === "home") return MARK_DOT.r;
  return mode === "gone" ? 0 : RUNNER;
}

export function setMode(body: Body, mode: Mode) {
  if (body.mode === mode) return;
  if (body.mode === "home") {
    body.vx = -190;
    body.vy = -430;
    body.direction = -1;
  }
  if (body.mode === "gone") {
    Object.assign(body, { x: LEFT_HILL.x, y: LEFT_HILL.y - 190, vx: 0, vy: 0, direction: 1 });
  }
  body.mode = mode;
}

export function settle(body: Body, index: number) {
  const { x, y, r } = createBody(body.id, index, body.mode);
  Object.assign(body, { x, y, r, vx: 0, vy: 0, angle: 0 });
}

export function advance(bodies: Body[], seconds: number, bounds = DEFAULT_BOUNDS) {
  const dot = bodies.find(({ mode }) => mode === "home");
  const steps = Math.round(seconds / STEP);
  for (let step = 0; step < steps; step += 1) {
    for (const body of bodies) move(body, bodies, dot, bounds);
  }
}

export function restingHeight(x: number): number {
  let y = 380;
  while (nearestOn(OUTLINE, { x, y }).distance > RUNNER + GAP) y += 1;
  return y;
}

function move(body: Body, bodies: Body[], dot: Body | undefined, bounds: Bounds) {
  body.r += (radiusFor(body.mode) - body.r) * (1 - Math.exp(-STEP * 11));
  if (body.mode === "gone") return;
  if (body.hand) {
    follow(body, body.hand);
    return;
  }
  if (body.mode === "home") {
    pull(body, MARK_DOT, 120, 15);
    return;
  }

  body.vy += GRAVITY * STEP;
  const speed = Math.hypot(body.vx, body.vy);
  if (speed > TOP_SPEED) {
    body.vx *= TOP_SPEED / speed;
    body.vy *= TOP_SPEED / speed;
  }
  body.x += body.vx * STEP;
  body.y += body.vy * STEP;

  if (dot) bounceOff(body, dot);
  const isOnFloor = keepInside(body, bounds);
  const ground = touch(body);
  if (isOnFloor || (ground && ground.y > -0.2)) {
    body.lostFor += STEP;
    body.vx *= 1 - STEP * 5;
    if (body.lostFor > 0.3) returnToHill(body);
    return;
  }
  if (!ground || ground.y > -0.2) return;
  body.lostFor = 0;
  roll(body, ground, body.mode === "run" ? body.pace * body.direction : 0);
  if (body.mode === "run") steer(body, bodies, dot !== undefined);
}

function follow(body: Body, hand: Point) {
  const x = body.x + (hand.x - body.x) * (1 - Math.exp(-STEP * 40));
  const y = body.y + (hand.y - body.y) * (1 - Math.exp(-STEP * 40));
  body.vx += ((x - body.x) / STEP - body.vx) * 0.06;
  body.vy += ((y - body.y) / STEP - body.vy) * 0.06;
  body.x = x;
  body.y = y;
}

function pull(body: Body, to: Point, stiffness: number, damping: number) {
  body.vx += ((to.x - body.x) * stiffness - body.vx * damping) * STEP;
  body.vy += ((to.y - body.y) * stiffness - body.vy * damping) * STEP;
  body.x += body.vx * STEP;
  body.y += body.vy * STEP;
  body.angle += (body.vx / Math.max(body.r, 1)) * STEP;
}

function keepInside(body: Body, { left, right, top, floor }: Bounds): boolean {
  const reach = body.r;
  if (body.x < left + reach || body.x > right - reach) {
    body.x = Math.min(right - reach, Math.max(left + reach, body.x));
    body.vx *= -0.6;
  }
  if (body.y < top + reach) {
    body.y = top + reach;
    body.vy = Math.abs(body.vy) * 0.4;
  }
  if (body.y <= floor - reach) return false;
  body.y = floor - reach;
  body.vy = body.vy > 90 ? body.vy * -BOUNCE : 0;
  return true;
}

function bounceOff(body: Body, dot: Body) {
  const reach = body.r + dot.r + GAP;
  const distance = Math.hypot(body.x - dot.x, body.y - dot.y) || 1;
  if (distance >= reach) return;
  const x = (body.x - dot.x) / distance;
  const y = (body.y - dot.y) / distance;
  body.x += (reach - distance) * x * 0.2;
  body.y += (reach - distance) * y * 0.2;
  const into = body.vx * x + body.vy * y;
  if (into >= 0) return;
  body.vx -= into * (1 + BOUNCE) * x;
  body.vy -= into * (1 + BOUNCE) * y;
}

function touch(body: Body): Point | null {
  const near = nearestOn(OUTLINE, body);
  const reach = body.r + GAP;
  if (!near.isInside && near.distance > reach) return null;
  const side = near.isInside ? -1 : 1;
  const x = ((body.x - near.x) / (near.distance || 1)) * side;
  const y = ((body.y - near.y) / (near.distance || 1)) * side;
  body.x = near.x + x * reach;
  body.y = near.y + y * reach;
  const into = body.vx * x + body.vy * y;
  if (into < 0) {
    const push = into * (into < -130 ? 1 + BOUNCE : 1);
    body.vx -= push * x;
    body.vy -= push * y;
  }
  return { x, y };
}

function roll(body: Body, ground: Point, wanted: number) {
  const tx = -ground.y;
  const ty = ground.x;
  const along = body.vx * tx + body.vy * ty;
  const uphill = GRAVITY * ty * STEP;
  const change = Math.max(-16, Math.min(16, (wanted - along) * 0.08)) - uphill;
  body.vx += change * tx;
  body.vy += change * ty;
  body.angle += (along / body.r) * STEP;
}

function steer(body: Body, bodies: Body[], isCupTaken: boolean) {
  if (body.x < LEFT_TURN) body.direction = 1;
  if (body.x > CUP) {
    body.direction = -1;
    hop(body, RIGHT_HILL.x, 40);
    return;
  }
  if (isCupTaken && body.x > SHOULDER) body.direction = -1;

  const landing = body.x + body.direction * body.r * 4.6;
  const canLeap = landing > LEFT_TURN + 20 && landing < SHOULDER - 20;
  if (canLeap && bodies.some((other) => body.id < other.id && isJustAhead(body, other))) {
    hop(body, landing, 34);
    return;
  }

  const beforeValley = (VALLEY - body.x) * body.direction;
  if (beforeValley > 74 || beforeValley < 0) body.hopsAt = Number.POSITIVE_INFINITY;
  else if (body.hopsAt === Number.POSITIVE_INFINITY) body.hopsAt = Math.random() < 0.55 ? 62 : -1;
  if (beforeValley > 0 && beforeValley < body.hopsAt) {
    body.hopsAt = -1;
    hop(body, VALLEY + body.direction * 60, 36);
  }
}

function isJustAhead(body: Body, other: Body): boolean {
  if (other === body || other.mode === "home" || other.mode === "gone" || other.hand) return false;
  const gap = (other.x - body.x) * body.direction;
  return gap > 0 && gap < body.r * 2.7 && Math.abs(other.y - body.y) < body.r;
}

function returnToHill(body: Body) {
  body.lostFor = 0;
  const hill = Math.abs(body.x - LEFT_HILL.x) < Math.abs(body.x - RIGHT_HILL.x) ? LEFT_HILL : RIGHT_HILL;
  body.direction = hill === LEFT_HILL ? 1 : -1;
  hop(body, hill.x, 70);
}

function hop(body: Body, x: number, height: number) {
  const ground = Math.min(LEFT_HILL.y - body.r - GAP, body.y);
  const rise = body.y - (ground - height);
  const up = Math.sqrt((2 * rise) / GRAVITY);
  const down = Math.sqrt((2 * height) / GRAVITY);
  body.vy = -GRAVITY * up;
  body.vx = (x - body.x) / (up + down);
}
