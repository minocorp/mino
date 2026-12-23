import { readFileSync, writeFileSync } from "node:fs";
import type { Rectangle } from "electron";

export interface SavedWindow {
  bounds: Rectangle;
  isMaximized: boolean;
}

const MIN_VISIBLE = 80;

export function isReachable(bounds: Rectangle, screens: Rectangle[]): boolean {
  return screens.some((screen) => {
    const width = Math.min(bounds.x + bounds.width, screen.x + screen.width) - Math.max(bounds.x, screen.x);
    const isTitleBarInside = screen.y <= bounds.y && bounds.y < screen.y + screen.height;
    return MIN_VISIBLE <= width && isTitleBarInside;
  });
}

export function loadWindow(file: string, screens: Rectangle[]): SavedWindow | null {
  try {
    const saved = JSON.parse(readFileSync(file, "utf8")) as SavedWindow;
    return isReachable(saved.bounds, screens) ? saved : null;
  } catch {
    return null;
  }
}

export function saveWindow(file: string, saved: SavedWindow): void {
  try {
    writeFileSync(file, JSON.stringify(saved));
  } catch (error) {
    console.error("Could not save the window size", error);
  }
}
