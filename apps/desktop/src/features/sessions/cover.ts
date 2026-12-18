export type Square = {
  x: number;
  y: number;
  size: number;
};

export function coverOf(width: number, height: number): Square {
  const size = Math.min(width, height);
  return { x: (width - size) / 2, y: (height - size) / 2, size };
}
