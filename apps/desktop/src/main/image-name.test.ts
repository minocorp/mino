import { expect, test } from "bun:test";

import { imageNameOf } from "./image-name";

test("an image from the web keeps its name and gets the extension of its type", () => {
  expect(imageNameOf("https://example.com/a/cat%20photo.jpeg?w=200", "webp")).toBe("cat photo.webp");
  expect(imageNameOf("https://example.com/", "png")).toBe("image.png");
  expect(imageNameOf("data:image/png;base64,AAAA", "png")).toBe("image.png");
});

test("a name from the web cannot point to another folder", () => {
  expect(imageNameOf("https://example.com/..%2F..%2Fsecret.png", "png")).toBe("..-..-secret.png");
  expect(imageNameOf("https://example.com/%E0%A4%A.png", "png")).toBe("%E0%A4%A.png");
});
