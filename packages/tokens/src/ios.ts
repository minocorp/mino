import { type Palette, toDisplayP3 } from "./color";
import type { Mode } from "./modes";

export const CATALOG_PATH = "apps/ios/Packages/DesignSystem/Sources/DesignSystem/Resources/Colors.xcassets";
export const SWIFT_PATH = "apps/ios/Packages/DesignSystem/Sources/DesignSystem/Tokens/MinoColors.swift";

type Appearance = { appearance: "luminosity" | "contrast"; value: "dark" | "high" };

const INFO = { author: "xcode", version: 1 };
const DARK: Appearance = { appearance: "luminosity", value: "dark" };
const HIGH: Appearance = { appearance: "contrast", value: "high" };
const APPEARANCES: Record<Mode, Appearance[]> = {
  light: [],
  dark: [DARK],
  "light-hc": [HIGH],
  "dark-hc": [DARK, HIGH],
};

export function ios(palettes: Record<Mode, Palette>): Map<string, string> {
  const names = [...palettes.light.keys()];
  const files = new Map([[`${CATALOG_PATH}/Contents.json`, json({ info: INFO })]]);
  for (const name of names) {
    files.set(`${CATALOG_PATH}/${camelCase(name)}.colorset/Contents.json`, json(colorset(name, palettes)));
  }
  files.set(SWIFT_PATH, swift(names.map(camelCase)));
  return files;
}

function colorset(name: string, palettes: Record<Mode, Palette>) {
  const colors = (Object.keys(APPEARANCES) as Mode[]).map((mode) => {
    const value = palettes[mode].get(name);
    if (value === undefined) throw new Error(`${name} is missing in ${mode}`);
    const [red, green, blue, alpha] = toDisplayP3(value);
    const appearances = APPEARANCES[mode];
    return {
      ...(appearances.length > 0 ? { appearances } : {}),
      color: {
        "color-space": "display-p3",
        components: { red: red.toFixed(4), green: green.toFixed(4), blue: blue.toFixed(4), alpha: alpha.toFixed(3) },
      },
      idiom: "universal",
    };
  });
  return { colors, info: INFO };
}

function swift(names: string[]): string {
  return [
    "import SwiftUI",
    "",
    "public enum MinoColorToken: String, CaseIterable, Sendable {",
    ...names.map((name) => `    case ${name}`),
    "",
    "    public var color: Color {",
    "        Color(rawValue, bundle: .module)",
    "    }",
    "}",
    "",
    "public struct MinoColors: Sendable {",
    ...names.map((name) => `    public var ${name}: Color { MinoColorToken.${name}.color }`),
    "}",
    "",
    "extension ShapeStyle where Self == Color {",
    "    public static var mino: MinoColors { MinoColors() }",
    "}",
    "",
  ].join("\n");
}

function camelCase(name: string): string {
  return name.replace(/-([a-z0-9])/g, (_, letter: string) => letter.toUpperCase());
}

function json(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}
