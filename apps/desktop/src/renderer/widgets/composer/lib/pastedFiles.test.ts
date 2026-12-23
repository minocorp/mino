import { expect, test } from "bun:test";

import { namePastedFiles } from "./pastedFiles";

const image = (name: string) => new File(["x"], name, { type: "image/png" });
const names = (files: File[]) => files.map(({ name }) => name);

test("pasted images without a name are numbered", () => {
  expect(names(namePastedFiles([image("image.png"), image("image.png")], []))).toEqual([
    "Pasted image 1.png",
    "Pasted image 2.png",
  ]);
});

test("numbering continues after the images already attached", () => {
  const taken = ["Pasted image 1.png", "notes.txt", "Pasted image 4.png"];
  expect(names(namePastedFiles([image("image.png")], taken))).toEqual(["Pasted image 5.png"]);
});

test("a pasted file keeps its own name", () => {
  expect(names(namePastedFiles([image("login screen.png")], []))).toEqual(["login screen.png"]);
});
