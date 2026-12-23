import { expect, test } from "bun:test";

import { buildTree, matchRows, treeRows } from "./fileRows";

const PATHS = ["README.md", "src/cart/total.ts", "src/file-10.ts", "src/file-2.ts", "docs/plan.md"];

const shown = (openFolders: string[]) =>
  treeRows(buildTree(PATHS), new Set(openFolders)).map((row) => `${"depth" in row ? row.depth : ""} ${row.path}`);

test("lists folders before files and opens them in place", () => {
  expect(shown([])).toEqual(["0 docs", "0 src", "0 README.md"]);
  expect(shown(["src"])).toEqual([
    "0 docs",
    "0 src",
    "1 src/cart",
    "1 src/file-2.ts",
    "1 src/file-10.ts",
    "0 README.md",
  ]);
});

test("puts matching names before matching folders", () => {
  const found = matchRows(["cart/a.ts", "src/my-cart.ts", "src/cart.ts", "other.ts"], " Cart ");
  expect(found.map((row) => row.path)).toEqual(["src/cart.ts", "src/my-cart.ts", "cart/a.ts"]);
});
