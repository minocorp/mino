import type { ITheme } from "@xterm/xterm";

type Slot = Exclude<keyof ITheme, "extendedAnsi">;

const TOKENS: Partial<Record<Slot, string>> = {
  foreground: "foreground",
  background: "background",
  cursor: "foreground",
  cursorAccent: "background",
  black: "foreground",
  red: "destructive",
  green: "success",
  yellow: "warning",
  blue: "info",
  magenta: "primary",
  cyan: "chart-2",
  white: "foreground",
  brightBlack: "muted-foreground",
  brightRed: "destructive",
  brightGreen: "success",
  brightYellow: "warning",
  brightBlue: "info",
  brightMagenta: "primary",
  brightCyan: "chart-2",
  brightWhite: "foreground",
};

const SELECTION_ALPHA = 0.25;

export function terminalTheme(element: Element): ITheme {
  const style = getComputedStyle(element);
  const read = colorReader();
  const tokenColor = (token: string, alpha = 1) => read(style.getPropertyValue(`--${token}`), alpha);
  const theme: ITheme = Object.fromEntries(
    Object.entries(TOKENS).map(([slot, token]) => [slot, tokenColor(token)]),
  );
  return { ...theme, selectionBackground: tokenColor("primary", SELECTION_ALPHA) };
}

export function terminalFont(element: Element): string {
  return getComputedStyle(element).getPropertyValue("--font-mono").trim() || "monospace";
}

function colorReader(): (color: string, alpha: number) => string {
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  return (color, alpha) => {
    if (!context) {
      return color;
    }
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = color.trim();
    context.fillRect(0, 0, 1, 1);
    const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
    return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
  };
}
