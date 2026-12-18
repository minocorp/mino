import { readFile } from "node:fs/promises";

import Color from "colorjs.io";

export type Oklch = {
  colorSpace: "oklch";
  components: [number, number, number];
  alpha?: number;
};

export type Source = Map<string, Oklch | string>;
export type Palette = Map<string, Oklch>;

type Entry = { $value: Oklch | string };
type Document = { $type: string } & Record<string, Entry>;

const REFERENCE = /^\{([a-z0-9-]+)\}$/;
const DECIMALS = 4;

export async function readSource(path: URL): Promise<Source> {
  const { $type, ...entries } = JSON.parse(await readFile(path, "utf8")) as Document;
  if ($type !== "color") throw new Error(`${path.pathname} is not a color document`);
  const source: Source = new Map();
  for (const [name, entry] of Object.entries(entries)) {
    source.set(name, parseValue(name, entry.$value));
  }
  return source;
}

export function resolve(source: Source): Palette {
  return new Map([...source.keys()].map((name) => [name, valueOf(source, name)]));
}

export function baseName(source: Source, name: string): string {
  const value = source.get(name);
  if (value === undefined) throw new Error(`unknown token ${name}`);
  return typeof value === "string" ? baseName(source, value) : name;
}

export function contrast(text: Oklch, surface: Oklch): number {
  return toColor(text).contrast(toColor(surface), "WCAG21");
}

export function withLightness(value: Oklch, lightness: number): Oklch {
  const [, chroma, hue] = value.components;
  return { ...value, components: [round(lightness), chroma, hue] };
}

export function toCss(value: Oklch): string {
  const [lightness, chroma, hue] = value.components.map(round);
  const alpha = value.alpha === undefined ? "" : ` / ${round(value.alpha * 100)}%`;
  return `oklch(${lightness} ${chroma} ${hue}${alpha})`;
}

export function toDisplayP3(value: Oklch): [number, number, number, number] {
  const mapped = toColor(value).toGamut({ space: "p3", method: "css" }).to("p3");
  const [red, green, blue] = mapped.coords.map((channel) => round(Math.min(1, Math.max(0, channel ?? 0))));
  return [red, green, blue, value.alpha ?? 1];
}

function parseValue(name: string, value: Oklch | string): Oklch | string {
  if (typeof value !== "string") {
    if (value.colorSpace !== "oklch") throw new Error(`${name} is not in oklch`);
    return value;
  }
  const match = REFERENCE.exec(value);
  if (!match) throw new Error(`${name} has an invalid reference ${value}`);
  return match[1];
}

function valueOf(source: Source, name: string): Oklch {
  const value = source.get(baseName(source, name));
  if (value === undefined || typeof value === "string") throw new Error(`unresolved token ${name}`);
  return value;
}

function toColor(value: Oklch): Color {
  return new Color("oklch", value.components, value.alpha ?? 1);
}

function round(value: number): number {
  return Number(value.toFixed(DECIMALS));
}
