import { expect, test } from "bun:test";

import { findFile } from "./findFile";

const list = {
  folder: "/work/shop",
  paths: ["README.md", "src/cart/index.ts", "src/cart/total.ts", "src/index.ts"],
  is_truncated: false,
};

test("finds files by path, absolute path, and unique ending", () => {
  const total = { kind: "file", path: "src/cart/total.ts" } as const;
  expect(findFile("src/cart/total.ts", list)).toEqual(total);
  expect(findFile("/work/shop/src/cart/total.ts", list)).toEqual(total);
  expect(findFile("cart/total.ts", list)).toEqual(total);
  expect(findFile("total.ts", list)).toEqual(total);
});

test("lists the candidates when several files or a folder match", () => {
  expect(findFile("index.ts", list)).toEqual({ kind: "list", query: "index.ts" });
  expect(findFile("src/cart", list)).toEqual({ kind: "list", query: "src/cart/" });
  expect(findFile("/work/shop", list)).toEqual({ kind: "list", query: "" });
});

test("finds nothing for unlisted files and partial names", () => {
  expect(findFile(".env", list)).toBeNull();
  expect(findFile("otal.ts", list)).toBeNull();
  expect(findFile("/work/shop-2/README.md", list)).toBeNull();
});
