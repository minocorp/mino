import { expect, test } from "bun:test";

import { fileReferenceOfLink, isFileReference, parseFileReference } from "./fileReference";

test("reads the line a reference points at", () => {
  expect(parseFileReference("src/a.ts")).toEqual({ path: "src/a.ts", line: null });
  expect(parseFileReference("./src/a.ts:42")).toEqual({ path: "src/a.ts", line: 42 });
  expect(parseFileReference("a.ts:42:7")).toEqual({ path: "a.ts", line: 42 });
  expect(parseFileReference("a.ts:42-50")).toEqual({ path: "a.ts", line: 42 });
  expect(parseFileReference("/shop/a.ts#L8-L12")).toEqual({ path: "/shop/a.ts", line: 8 });
  expect(parseFileReference("src\\cart\\a.ts")).toEqual({ path: "src/cart/a.ts", line: null });
});

test("tells files from other code", () => {
  for (const code of [
    "index.ts",
    "src/a.ts:42",
    ".github/ci.yml",
    "/shop/a.rs",
    "app/[id]/page.tsx",
    "docs/.env.local",
  ]) {
    expect([code, isFileReference(code)]).toEqual([code, true]);
  }
  for (const code of [
    "session.id",
    "console.log",
    "cargo test a.rs",
    "files/list",
    "foo()",
    "*.ts",
    "https://a.io/b.html",
    "v1.2",
    ".ts",
  ]) {
    expect([code, isFileReference(code)]).toEqual([code, false]);
  }
});

test("tells file links from web links", () => {
  expect(fileReferenceOfLink("src/a.ts")).toBe("src/a.ts");
  expect(fileReferenceOfLink("a.ts:42")).toBe("a.ts:42");
  expect(fileReferenceOfLink("/shop/my%20notes.md")).toBe("/shop/my notes.md");
  expect(fileReferenceOfLink("C:\\shop\\a.ts")).toBe("C:\\shop\\a.ts");
  for (const href of ["https://mino.dev", "mailto:a@b.c", "javascript:alert(1)", "#usage", "//cdn.io/a.js", ""]) {
    expect(fileReferenceOfLink(href)).toBeNull();
  }
});
