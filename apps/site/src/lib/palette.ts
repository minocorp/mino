import { type MinoThemeMode, minoPalettes } from "@mino/tokens/src/generated/palettes";

function declarations(mode: MinoThemeMode): string {
  const scheme = mode.startsWith("dark") ? "dark" : "light";
  const colors = Object.entries(minoPalettes[mode]).map(([name, value]) => `--${name}:${value}`);
  return [...colors, `--call:${minoPalettes.dark.warning}`, `--lit:${minoPalettes.dark.foreground}`, `color-scheme:${scheme}`].join(";");
}

export const paletteCss = [
  `:root,.day{${declarations("light")}}`,
  `@media(prefers-contrast:more){:root,.day{${declarations("light-hc")}}}`,
  `@media(prefers-color-scheme:dark){:root,.day{${declarations("dark")}}}`,
  `@media(prefers-color-scheme:dark)and (prefers-contrast:more){:root,.day{${declarations("dark-hc")}}}`,
  `.night{${declarations("dark")}}`,
  `@media(prefers-contrast:more){.night{${declarations("dark-hc")}}}`,
].join("");
