import { expect, test } from "bun:test";

import { errorMessage } from "./errors";

test("strips the transport prefixes from remote errors", () => {
  const error = new Error("Error invoking remote method 'mino:rpc': Error: session not found");
  expect(errorMessage(error)).toBe("session not found");
});

test("accepts plain values", () => {
  expect(errorMessage("offline")).toBe("offline");
});
