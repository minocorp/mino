import { baseName, contrast, type Oklch, resolve, type Source, withLightness } from "./color";
import { PAIRS } from "./contrast";

const STEP = 0.005;
const STEPS = 200;
const POLES = [0, 1];

export function increaseContrast(source: Source, minimum: number): Source {
  const surfacesOf = surfacesByText(source);
  const values = resolve(source);
  const valueOf = (name: string) => {
    const value = values.get(name);
    if (value === undefined) throw new Error(`unknown token ${name}`);
    return value;
  };
  const reaches = (text: Oklch, surface: Oklch) => contrast(text, surface) >= minimum;
  for (const name of dependencyOrder(surfacesOf)) {
    const dependents = [...surfacesOf].filter(([, surfaces]) => surfaces.includes(name));
    const meetsSurfaces = (candidate: Oklch) =>
      (surfacesOf.get(name) ?? []).every((surface) => reaches(candidate, valueOf(surface)));
    const leavesRoom = (candidate: Oklch) =>
      dependents.every(([dependent, surfaces]) =>
        POLES.some((pole) =>
          surfaces.every((surface) =>
            reaches(withLightness(valueOf(dependent), pole), surface === name ? candidate : valueOf(surface)),
          ),
        ),
      );
    values.set(name, nearest(valueOf(name), (candidate) => meetsSurfaces(candidate) && leavesRoom(candidate), name));
  }
  return new Map([...source].map(([name, value]) => [name, typeof value === "string" ? value : valueOf(name)]));
}

function surfacesByText(source: Source): Map<string, string[]> {
  const surfacesOf = new Map<string, string[]>();
  for (const [text, surface] of PAIRS) {
    const name = baseName(source, text);
    surfacesOf.set(name, [...(surfacesOf.get(name) ?? []), baseName(source, surface)]);
  }
  return surfacesOf;
}

function dependencyOrder(surfacesOf: Map<string, string[]>): string[] {
  const order: string[] = [];
  const visit = (name: string, path: Set<string>) => {
    if (order.includes(name)) return;
    if (path.has(name)) throw new Error(`contrast pairs form a cycle at ${name}`);
    for (const surface of surfacesOf.get(name) ?? []) {
      if (surfacesOf.has(surface)) visit(surface, new Set([...path, name]));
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
