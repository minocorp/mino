export const MODES = ["light", "dark", "light-hc", "dark-hc"] as const;

export type Mode = (typeof MODES)[number];

export function mapModes<From, To>(values: Record<Mode, From>, transform: (value: From) => To): Record<Mode, To> {
  return Object.fromEntries(MODES.map((mode) => [mode, transform(values[mode])])) as Record<Mode, To>;
}
