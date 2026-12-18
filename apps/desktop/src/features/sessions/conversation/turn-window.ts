export type TurnWindow = {
  start: number;
  end: number;
};

export function windowAround(heights: readonly number[], top: number, height: number, overscan: number): TurnWindow {
  const from = top - overscan;
  const to = top + height + overscan;
  let offset = 0;
  let start = heights.length;
  let end = heights.length;
  for (const [index, size] of heights.entries()) {
    const bottom = offset + size;
    if (start === heights.length && bottom > from) {
      start = index;
    }
    if (offset >= to) {
      end = index;
      break;
    }
    offset = bottom;
  }
  if (start >= end) {
    return { start: Math.max(0, heights.length - 1), end: heights.length };
  }
  return { start, end };
}

export function tailWindow(sizes: readonly number[], budget: number): TurnWindow {
  let start = sizes.length;
  let kept = 0;
  while (start > 0 && (start === sizes.length || kept + sizes[start - 1] <= budget)) {
    start -= 1;
    kept += sizes[start];
  }
  return { start, end: sizes.length };
}

export function sumOf(heights: readonly number[], start: number, end: number): number {
  let total = 0;
  for (let index = start; index < end; index += 1) {
    total += heights[index];
  }
  return total;
}
