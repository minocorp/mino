const MOBILE_WIDTH = 390;
const MIN_SIZE = 100;

export type Viewport = "desktop" | "mobile";

type Box = Pick<DOMRect, "left" | "top" | "width" | "height">;

export function nativeBounds(box: Box, { zoom, viewport }: { zoom: number; viewport: Viewport }) {
  const available = box.width * zoom;
  const width = viewport === "mobile" ? Math.min(MOBILE_WIDTH, available) : available;
  const left = box.left * zoom + (available - width) / 2;
  const x = Math.round(left);
  const y = Math.round(box.top * zoom);
  return {
    x,
    y,
    width: Math.max(MIN_SIZE, Math.round(left + width) - x),
    height: Math.max(MIN_SIZE, Math.round((box.top + box.height) * zoom) - y),
  };
}
