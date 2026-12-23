import { contrast, type Oklch, type Palette } from "./color";
import type { Mode } from "./modes";

export type Tier = "text" | "graphic";

export type Minimum = Record<Tier, number>;

export const MINIMUM: Record<Mode, Minimum> = {
  light: { text: 4.5, graphic: 3 },
  dark: { text: 4.5, graphic: 3 },
  "light-hc": { text: 7, graphic: 4.5 },
  "dark-hc": { text: 7, graphic: 4.5 },
};

const TEXT_PAIRS: readonly (readonly [text: string, surface: string])[] = [
  ["foreground", "background"],
  ["foreground", "muted"],
  ["foreground", "secondary"],
  ["foreground", "accent"],
  ["foreground", "segment"],
  ["card-foreground", "card"],
  ["foreground", "raised"],
  ["muted-foreground", "raised"],
  ["signal", "raised"],
  ["popover-foreground", "popover"],
  ["muted-foreground", "background"],
  ["muted-foreground", "card"],
  ["muted-foreground", "popover"],
  ["muted-foreground", "muted"],
  ["muted-foreground", "accent"],
  ["muted-foreground", "secondary"],
  ["muted-foreground", "sidebar"],
  ["muted-foreground", "sidebar-accent"],
  ["primary", "background"],
  ["primary", "card"],
  ["signal", "background"],
  ["signal", "card"],
  ["signal", "popover"],
  ["signal-foreground", "signal-fill"],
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
  ["merged", "background"],
  ["merged", "sidebar"],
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

const GRAPHIC_PAIRS: readonly (readonly [mark: string, surface: string])[] = [
  ["subtle-foreground", "background"],
  ["subtle-foreground", "card"],
  ["subtle-foreground", "raised"],
  ["subtle-foreground", "popover"],
  ["subtle-foreground", "muted"],
  ["subtle-foreground", "sidebar"],
];

export type Pair = { text: string; surface: string; tier: Tier };

export const PAIRS: readonly Pair[] = [
  ...TEXT_PAIRS.map(([text, surface]) => ({ text, surface, tier: "text" as const })),
  ...GRAPHIC_PAIRS.map(([text, surface]) => ({ text, surface, tier: "graphic" as const })),
];

export function checkContrast(palettes: Record<Mode, Palette>): string[] {
  return (Object.keys(palettes) as Mode[]).flatMap((mode) =>
    PAIRS.flatMap(({ text, surface, tier }) => {
      const minimum = MINIMUM[mode][tier];
      const ratio = contrast(colorOf(palettes[mode], text), colorOf(palettes[mode], surface));
      return ratio < minimum ? [`${mode}: ${text} on ${surface} is ${ratio.toFixed(2)}:1, needs ${minimum}:1`] : [];
    }),
  );
}

function colorOf(palette: Palette, name: string): Oklch {
  const color = palette.get(name);
  if (color === undefined) throw new Error(`unknown token ${name}`);
  if (color.alpha !== undefined) throw new Error(`${name} is translucent and cannot be checked for contrast`);
  return color;
}
