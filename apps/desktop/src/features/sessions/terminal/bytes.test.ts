import { describe, expect, it } from "vitest";

import { bytesOf } from "./bytes";

describe("bytesOf", () => {
  it("decodes the bytes a terminal printed", () => {
    expect([...bytesOf("aGk=")]).toEqual([104, 105]);
  });

  it("keeps multibyte text as raw bytes for the terminal to decode", () => {
    expect(new TextDecoder().decode(bytesOf("7ZWc6riA"))).toBe("한글");
  });

  it("decodes nothing to no bytes", () => {
    expect(bytesOf("")).toHaveLength(0);
  });
});
