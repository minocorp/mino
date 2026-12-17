import { describe, expect, it } from "vitest";

import { ageOf, countOf, durationOf, effortName, splitPath } from "./format";

describe("format", () => {
  it("shortens ages to their largest unit", () => {
    const ages = [5_000, 120_000, 5 * 3_600_000, 50 * 3_600_000].map((age) => ageOf(0, age));
    expect(ages).toEqual(["now", "2m", "5h", "2d"]);
  });

  it("writes durations with two units at most", () => {
    const durations = [48_000, 400_000, 3_900_000].map(durationOf);
    expect(durations).toEqual(["48s", "6m 40s", "1h 5m"]);
  });

  it("counts one thing without a plural", () => {
    expect([countOf(1, "file"), countOf(2, "file")]).toEqual(["1 file", "2 files"]);
  });

  it("names effort levels", () => {
    expect(["low", "xhigh"].map(effortName)).toEqual(["Low", "Extra high"]);
  });

  it("splits paths into folder and name", () => {
    expect(splitPath("src/cart/total.ts")).toEqual({ folder: "src/cart", name: "total.ts" });
    expect(splitPath("src/cart/")).toEqual({ folder: "src", name: "cart" });
    expect(splitPath("README.md")).toEqual({ folder: "", name: "README.md" });
  });
});
