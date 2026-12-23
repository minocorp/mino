import { baseName, contrast, type Oklch, resolve, type Source, withLightness } from "./color";
import { type Minimum, PAIRS } from "./contrast";

const STEP = 0.005;
const STEPS = 200;
const POLES = [0, 1];
const LINES = ["border", "input"];
const LINE_STRENGTH = 3;

type Requirement = { surface: string; minimum: number };

export function increaseContrast(source: Source, minimum: Minimum): Source {
  const surfacesOf = surfacesByText(source, minimum);
  const values = resolve(source);
  const valueOf = (name: string) => {
    const value = values.get(name);
    if (value === undefined) throw new Error(`unknown token ${name}`);
    return value;
  };
  const reaches = (text: Oklch, surface: Oklch, minimum: number) => contrast(text, surface) >= minimum;
  for (const name of dependencyOrder(surfacesOf)) {
    const dependents = [...surfacesOf].filter(([, surfaces]) => surfaces.some(({ surface }) => surface === name));
    const meetsSurfaces = (candidate: Oklch) =>
      (surfacesOf.get(name) ?? []).every(({ surface, minimum }) => reaches(candidate, valueOf(surface), minimum));
    const leavesRoom = (candidate: Oklch) =>
      dependents.every(([dependent, surfaces]) =>
        POLES.some((pole) =>
          surfaces.every(({ surface, minimum }) =>
            reaches(withLightness(valueOf(dependent), pole), surface === name ? candidate : valueOf(surface), minimum),
          ),
        ),
      );
    values.set(
      name,
      nearest(valueOf(name), (candidate) => meetsSurfaces(candidate) && leavesRoom(candidate), name),
    );
  }
  for (const name of LINES) values.set(name, strengthen(valueOf(name)));
  return new Map([...source].map(([name, value]) => [name, typeof value === "string" ? value : valueOf(name)]));
}

function strengthen(line: Oklch): Oklch {
  return { ...line, alpha: Number(((line.alpha ?? 1) * LINE_STRENGTH).toFixed(3)) };
}

function surfacesByText(source: Source, minimum: Minimum): Map<string, Requirement[]> {
  const surfacesOf = new Map<string, Requirement[]>();
  for (const { text, surface, tier } of PAIRS) {
    const name = baseName(source, text);
    surfacesOf.set(name, [
      ...(surfacesOf.get(name) ?? []),
      { surface: baseName(source, surface), minimum: minimum[tier] },
    ]);
  }
  return surfacesOf;
}

function dependencyOrder(surfacesOf: Map<string, Requirement[]>): string[] {
  const order: string[] = [];
  const visit = (name: string, path: Set<string>) => {
    if (order.includes(name)) return;
    if (path.has(name)) throw new Error(`contrast pairs form a cycle at ${name}`);
    for (const { surface } of surfacesOf.get(name) ?? []) {
      visit(surface, new Set([...path, name]));
    }
    order.push(name);
  };
  for (const name of surfacesOf.keys()) visit(name, new Set());
  return order;
}

function nearest(color: Oklch, accepts: (candidate: Oklch) => boolean, name: string): Oklch {
  const [lightness] = color.components;
  for (let step = 0; step <= STEPS; step++) {
    for (const candidate of [lightness - step * STEP, lightness + step * STEP]) {
      if (candidate < 0 || candidate > 1) continue;
      const shifted = withLightness(color, candidate);
      if (accepts(shifted)) return shifted;
    }
  }
  throw new Error(`${name} cannot reach its contrast target by changing lightness`);
}
