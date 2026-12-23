const systemDark = window.matchMedia("(prefers-color-scheme: dark)");
const systemContrast = window.matchMedia("(prefers-contrast: more)");

export type ThemeName = "dark" | "light" | "dark-hc" | "light-hc";

export function readSystemTheme(): "dark" | "light" {
  return systemDark.matches ? "dark" : "light";
}

export function subscribeSystemTheme(onChange: () => void): () => void {
  systemDark.addEventListener("change", onChange);
  return () => systemDark.removeEventListener("change", onChange);
}

export function readSystemContrast(): boolean {
  return systemContrast.matches;
}

export function subscribeSystemContrast(onChange: () => void): () => void {
  systemContrast.addEventListener("change", onChange);
  return () => systemContrast.removeEventListener("change", onChange);
}

export function tokenHex(name: string): string {
  const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("canvas is unavailable");
  context.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(`--${name}`);
  context.fillRect(0, 0, 1, 1);
  const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
  return `#${[red, green, blue].map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}
