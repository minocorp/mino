import { describe, expect, test } from "bun:test";
import { join, normalize } from "node:path";
import { Glob } from "bun";

const LAYERS = ["shared", "entities", "features", "widgets", "pages", "app"];
const UNSLICED = ["shared", "app"];

interface Import {
  file: string;
  target: string;
}

function partsOf(path: string): { layer: string; slice: string; rest: string[] } {
  const [layer = "", slice = "", ...rest] = path.split("/");
  return { layer, slice, rest };
}

async function readImports(): Promise<Import[]> {
  const imports: Import[] = [];
  for await (const file of new Glob("*/**/*.{ts,tsx}").scan(import.meta.dir)) {
    const source = await Bun.file(join(import.meta.dir, file)).text();
    for (const [, specifier = ""] of source.matchAll(/(?:from|import|import\()\s*"([^"]+)"/g)) {
      if (!/^(@\/|\.)/.test(specifier)) continue;
      const target = specifier.startsWith("@/") ? specifier.slice(2) : normalize(join(file, "..", specifier));
      if (!target.startsWith("../")) imports.push({ file, target });
    }
  }
  return imports;
}

const imports = await readImports();

function violations(isViolation: (from: ReturnType<typeof partsOf>, to: ReturnType<typeof partsOf>) => boolean) {
  return imports
    .filter(({ file, target }) => isViolation(partsOf(file), partsOf(target)))
    .map(({ file, target }) => `${file} -> ${target}`);
}

const isSameSlice = (from: ReturnType<typeof partsOf>, to: ReturnType<typeof partsOf>) =>
  from.layer === to.layer && (UNSLICED.includes(from.layer) || from.slice === to.slice);

describe("renderer layers", () => {
  test("every file belongs to a known layer", () => {
    expect(imports.length).toBeGreaterThan(0);
    expect(violations((from, to) => !LAYERS.includes(from.layer) || !LAYERS.includes(to.layer))).toEqual([]);
  });

  test("a slice imports only from the layers below it", () => {
    expect(
      violations((from, to) => !isSameSlice(from, to) && LAYERS.indexOf(to.layer) >= LAYERS.indexOf(from.layer)),
    ).toEqual([]);
  });

  test("a slice is imported through its index", () => {
    expect(
      violations((from, to) => !isSameSlice(from, to) && !UNSLICED.includes(to.layer) && to.rest.length > 0),
    ).toEqual([]);
  });
});
