import type { ITheme } from "@xterm/xterm";

import { tokenHex } from "@/shared/lib/theme";

const SELECTION_ALPHA = "47";

const TOKENS = {
  background: "background",
  foreground: "foreground",
  cursor: "foreground",
  cursorAccent: "background",
  black: "muted-foreground",
  red: "destructive",
  green: "success",
  yellow: "warning",
  blue: "signal",
  magenta: "syntax-keyword",
  cyan: "info",
  white: "foreground",
  brightBlack: "muted-foreground",
  brightRed: "destructive",
  brightGreen: "success",
  brightYellow: "warning",
  brightBlue: "signal",
  brightMagenta: "syntax-keyword",
  brightCyan: "info",
  brightWhite: "foreground",
} satisfies ITheme;

export function terminalTheme(): ITheme {
  const colors = Object.fromEntries(Object.entries(TOKENS).map(([slot, token]) => [slot, tokenHex(token)]));
  return { ...colors, selectionBackground: `${tokenHex("signal")}${SELECTION_ALPHA}` };
}
