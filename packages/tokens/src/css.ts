import { type Oklch, type Palette, toHex } from "./color";
import type { Mode } from "./modes";

export const DESKTOP_CSS_PATH = "apps/desktop/src/renderer/styles/tokens.css";
export const WINDOW_COLORS_PATH = "apps/desktop/src/main/window-colors.ts";
export const TS_PALETTES_PATH = "packages/tokens/src/generated/palettes.ts";

export function webAndTs(palettes: Record<Mode, Palette>): Map<string, string> {
  const files = new Map<string, string>();
  files.set(DESKTOP_CSS_PATH, css(palettes));
  files.set(WINDOW_COLORS_PATH, windowColors(palettes));
  files.set(TS_PALETTES_PATH, tsPalettes(palettes));
  return files;
}

function css(palettes: Record<Mode, Palette>): string {
  const tokenNames = [...palettes.light.keys()];

  const block = (selector: string, scheme: "light" | "dark", palette: Palette) => {
    const vars: string[] = [];
    for (const [name, color] of palette.entries()) {
      const value = formatOklch(color);
      vars.push(`  --${name}: ${value};`);
      vars.push(`  --mino-${name}: var(--${name});`);
    }
    const success = palette.get("success");
    const destructive = palette.get("destructive");
    if (success) {
      vars.push(`  --diff-add-bg: ${formatOklchAlpha(success, 0.1)};`);
      vars.push(`  --diff-add-word: ${formatOklchAlpha(success, 0.14)};`);
      vars.push(`  --mino-diff-add-bg: var(--diff-add-bg);`);
      vars.push(`  --mino-diff-add-word: var(--diff-add-word);`);
    }
    if (destructive) {
      vars.push(`  --diff-del-bg: ${formatOklchAlpha(destructive, 0.1)};`);
      vars.push(`  --diff-del-word: ${formatOklchAlpha(destructive, 0.14)};`);
      vars.push(`  --mino-diff-del-bg: var(--diff-del-bg);`);
      vars.push(`  --mino-diff-del-word: var(--diff-del-word);`);
    }
    vars.push(`  color-scheme: ${scheme};`);
    return `${selector} {\n${vars.join("\n")}\n}`;
  };

  const themeLines = [
    ...tokenNames.map((name) => `  --color-${name}: var(--${name});`),
    `  --color-diff-add-bg: var(--diff-add-bg);`,
    `  --color-diff-add-word: var(--diff-add-word);`,
    `  --color-diff-del-bg: var(--diff-del-bg);`,
    `  --color-diff-del-word: var(--diff-del-word);`,
  ];

  return [
    block(':root, [data-theme="light"]', "light", palettes.light),
    block('[data-theme="dark"]', "dark", palettes.dark),
    block('[data-theme="light-hc"]', "light", palettes["light-hc"]),
    block('[data-theme="dark-hc"]', "dark", palettes["dark-hc"]),
    `@theme inline {\n${themeLines.join("\n")}\n}`,
    "",
  ].join("\n\n");
}

function windowColors(palettes: Record<Mode, Palette>): string {
  const hex = (mode: Mode) => {
    const sidebar = palettes[mode].get("sidebar");
    if (sidebar === undefined) throw new Error(`sidebar is missing in ${mode}`);
    return toHex(sidebar);
  };
  return `export const WINDOW_BACKGROUND = { dark: "${hex("dark")}", light: "${hex("light")}" } as const;\n`;
}

function tsPalettes(palettes: Record<Mode, Palette>): string {
  const modes = Object.fromEntries(
    (Object.keys(palettes) as Mode[]).map((mode) => [
      mode,
      Object.fromEntries([...palettes[mode].entries()].map(([name, color]) => [name, formatOklch(color)])),
    ]),
  );
  return `export const minoPalettes = ${JSON.stringify(modes, null, 2)} as const;\n\nexport type MinoThemeMode = keyof typeof minoPalettes;\nexport type MinoTokenName = keyof (typeof minoPalettes)["dark"];\n`;
}

function formatOklch(color: Oklch): string {
  const [l, c, h] = color.components;
  if (color.alpha !== undefined && color.alpha < 1) {
    return `oklch(${l} ${c} ${h} / ${color.alpha})`;
  }
  return `oklch(${l} ${c} ${h})`;
}

function formatOklchAlpha(color: Oklch, alpha: number): string {
  const [l, c, h] = color.components;
  return `oklch(${l} ${c} ${h} / ${alpha})`;
}
