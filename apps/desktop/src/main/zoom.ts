export type ZoomStep = "in" | "out" | "reset";

const FACTORS = [0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
const TOP_BAR_HEIGHT = 45;
const WINDOW_BUTTON_SIZE = 12;
const WINDOW_BUTTON_LEFT = 14;

function distance(a: number, b: number): number {
  return Math.abs(a - b);
}

export function nextZoom(current: number, step: ZoomStep): number {
  if (step === "reset") return 1;
  const nearest = FACTORS.reduce((best, factor) => (distance(factor, current) < distance(best, current) ? factor : best));
  const index = FACTORS.indexOf(nearest) + (step === "in" ? 1 : -1);
  return FACTORS[Math.max(0, Math.min(FACTORS.length - 1, index))];
}

export function windowButtonPosition(zoom: number): { x: number; y: number } {
  return { x: WINDOW_BUTTON_LEFT, y: Math.round((TOP_BAR_HEIGHT * zoom - WINDOW_BUTTON_SIZE) / 2) };
}
