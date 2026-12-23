export interface Point {
  x: number;
  y: number;
}

const CURVE_PARTS = 14;

export function outlineOf(path: string): Point[] {
  const points: Point[] = [];
  let at: Point = { x: 0, y: 0 };
  for (const [, command, rest] of path.matchAll(/([MCVZ])([^MCVZ]*)/g)) {
    const numbers = (rest ?? "").trim().split(/\s+/).filter(Boolean).map(Number);
    if (command === "M") at = { x: numbers[0]!, y: numbers[1]! };
    if (command === "V") at = { x: at.x, y: numbers[0]! };
    if (command === "C") {
      const [x1, y1, x2, y2, x3, y3] = numbers as [number, number, number, number, number, number];
      for (let part = 1; part < CURVE_PARTS; part += 1) {
        const t = part / CURVE_PARTS;
        points.push({ x: bezier(at.x, x1, x2, x3, t), y: bezier(at.y, y1, y2, y3, t) });
      }
      at = { x: x3, y: y3 };
    }
    if (command !== "Z") points.push(at);
  }
  return points;
}

function bezier(a: number, b: number, c: number, d: number, t: number): number {
  const s = 1 - t;
  return s * s * s * a + 3 * s * s * t * b + 3 * s * t * t * c + t * t * t * d;
}

export function nearestOn(outline: Point[], { x, y }: Point): Point & { distance: number; isInside: boolean } {
  let best = { x: 0, y: 0, distance: Number.POSITIVE_INFINITY };
  let isInside = false;
  let from = outline.at(-1)!;
  for (const to of outline) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const along = Math.min(1, Math.max(0, ((x - from.x) * dx + (y - from.y) * dy) / (dx * dx + dy * dy || 1)));
    const px = from.x + dx * along;
    const py = from.y + dy * along;
    const distance = Math.hypot(x - px, y - py);
    if (distance < best.distance) best = { x: px, y: py, distance };
    if (to.y > y !== from.y > y && x < ((from.x - to.x) * (y - to.y)) / (from.y - to.y) + to.x) isInside = !isInside;
    from = to;
  }
  return { ...best, isInside };
}
