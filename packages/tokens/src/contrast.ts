import { contrast, type Oklch, type Palette } from "./color";
import type { Mode } from "./modes";

export const MINIMUM: Record<Mode, number> = { light: 4.5, dark: 4.5, "light-hc": 7, "dark-hc": 7 };

export const PAIRS: readonly (readonly [text: string, surface: string])[] = [
  ["foreground", "background"],
  ["foreground", "muted"],
  ["foreground", "secondary"],
  ["foreground", "accent"],
  ["card-foreground", "card"],
  ["popover-foreground", "popover"],
  ["muted-foreground", "background"],
  ["muted-foreground", "card"],
  ["muted-foreground", "popover"],
  ["muted-foreground", "muted"],
  ["muted-foreground", "accent"],
  ["muted-foreground", "sidebar"],
  ["primary", "background"],
  ["primary", "card"],
  ["secondary-foreground", "secondary"],
  ["accent-foreground", "accent"],
  ["primary-foreground", "primary"],
  ["destructive-foreground", "destructive"],
  ["success-foreground", "success"],
  ["warning-foreground", "warning"],
  ["info-foreground", "info"],
  ["destructive", "background"],
  ["destructive", "card"],
  ["success", "background"],
  ["success", "card"],
  ["warning", "background"],
  ["warning", "card"],
  ["info", "background"],
  ["info", "card"],
  ["syntax-keyword", "background"],
  ["syntax-keyword", "card"],
  ["syntax-string", "background"],
  ["syntax-string", "card"],
  ["syntax-comment", "background"],
  ["syntax-comment", "card"],
  ["syntax-constant", "background"],
  ["syntax-constant", "card"],
  ["syntax-function", "background"],
  ["syntax-function", "card"],
  ["syntax-type", "background"],
  ["syntax-type", "card"],
  ["syntax-tag", "background"],
  ["syntax-tag", "card"],
  ["sidebar-foreground", "sidebar"],
  ["sidebar-accent-foreground", "sidebar-accent"],
  ["sidebar-primary-foreground", "sidebar-primary"],
];

export function checkContrast(palettes: Record<Mode, Palette>): string[] {
  return (Object.keys(palettes) as Mode[]).flatMap((mode) =>
    PAIRS.flatMap(([text, surface]) => {
      const ratio = contrast(colorOf(palettes[mode], text), colorOf(palettes[mode], surface));
      return ratio < MINIMUM[mode] ? [`${mode}: ${text} on ${surface} is ${ratio.toFixed(2)}:1, needs ${MINIMUM[mode]}:1`] : [];
    }),
  );
}

function colorOf(palette: Palette, name: string): Oklch {
  const color = palette.get(name);
  if (color === undefined) throw new Error(`unknown token ${name}`);
  if (color.alpha !== undefined) throw new Error(`${name} is translucent and cannot be checked for contrast`);
  return color;
}
