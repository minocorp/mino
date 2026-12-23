import { describe, expect, test } from "bun:test";

import { shouldFollow } from "./useFollowEnd";

const following = { isFollowing: true, isDragging: false, top: 900 };
const reading = { isFollowing: false, isDragging: false, top: 300 };

describe("shouldFollow", () => {
  test("keeps following when content grows before the scroll event arrives", () => {
    expect(shouldFollow(following, { top: 1200, distanceToEnd: 2000 })).toBe(true);
  });

  test("keeps following when a measured row moves the position up", () => {
    expect(shouldFollow(following, { top: 700, distanceToEnd: 200 })).toBe(true);
  });

  test("stops when the reader drags up", () => {
    expect(shouldFollow({ ...following, isDragging: true }, { top: 700, distanceToEnd: 200 })).toBe(false);
  });

  test("resumes only when moving down near the end", () => {
    expect(shouldFollow(reading, { top: 400, distanceToEnd: 500 })).toBe(false);
    expect(shouldFollow(reading, { top: 290, distanceToEnd: 20 })).toBe(false);
    expect(shouldFollow(reading, { top: 790, distanceToEnd: 20 })).toBe(true);
  });

  test("resumes at the very end", () => {
    expect(shouldFollow(reading, { top: 200, distanceToEnd: 0 })).toBe(true);
  });
});
