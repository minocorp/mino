import { expect, test } from "bun:test";

import { MARK_DOT, MARK_PATH } from "@/lib/mark";

import { nearestOn, outlineOf } from "./outline";
import { advance, type Body, type Bounds, createBody, RUNNER, setMode } from "./physics";

const WIDE: Bounds = { left: -300, right: 1012, top: -100, floor: 801 };
const outline = outlineOf(MARK_PATH);
const frames = (bodies: Body[], seconds: number, look: (body: Body) => void) => {
  for (let frame = 0; frame < seconds * 60; frame += 1) {
    advance(bodies, 1 / 60, WIDE);
    bodies.forEach(look);
  }
};

test("runners cross both hills and never sink into the m", () => {
  const bodies = ["a", "b", "c"].map((id, index) => createBody(id, index, "run"));
  const seen = new Map(bodies.map(({ id }) => [id, { left: 999, right: 0 }]));
  frames(bodies, 90, (body) => {
    const near = nearestOn(outline, body);
    expect(near.isInside).toBe(false);
    expect(near.distance).toBeGreaterThan(RUNNER * 0.9);
    const range = seen.get(body.id)!;
    expect(body.y).toBeLessThan(700);
    range.left = Math.min(range.left, body.x);
    range.right = Math.max(range.right, body.x);
  });
  for (const { left, right } of seen.values()) {
    expect(left).toBeLessThan(420);
    expect(left).toBeGreaterThan(280);
    expect(right).toBeGreaterThan(720);
  }
});

test("an agent with a question becomes the dot of the logo", () => {
  const body = createBody("a", 0, "run");
  setMode(body, "home");
  advance([body], 1.6);
  expect(Math.hypot(body.x - MARK_DOT.x, body.y - MARK_DOT.y)).toBeLessThan(2);
  expect(body.r).toBeCloseTo(MARK_DOT.r, 0);
});

test("runners keep out of the cup while the dot is there", () => {
  const dot = createBody("dot", 0, "home");
  const runner = createBody("a", 1, "run");
  frames([dot, runner], 40, () => {
    expect(Math.hypot(runner.x - dot.x, runner.y - dot.y)).toBeGreaterThan(MARK_DOT.r + RUNNER);
  });
});

test("a thrown runner finds its way back onto the m", () => {
  for (const [vx, vy] of [[-1800, -300], [1800, -500], [300, -1800], [1500, 900]] as const) {
    const body = createBody("a", 1, "run");
    Object.assign(body, { vx, vy });
    advance([body], 7);
    let highest = 999;
    frames([body], 4, ({ y }) => {
      highest = Math.min(highest, y);
    });
    expect(highest).toBeLessThan(449);
  }
});
