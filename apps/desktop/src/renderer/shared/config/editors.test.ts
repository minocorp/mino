import { expect, test } from "bun:test";

import { editorName, fileManagerName } from "./editors";

test("uses platform-appropriate file manager names", () => {
  expect(fileManagerName("darwin")).toBe("Finder");
  expect(fileManagerName("win32")).toBe("File Explorer");
  expect(fileManagerName("linux")).toBe("Files");

  expect(editorName("finder", "darwin")).toBe("Finder");
  expect(editorName("finder", "win32")).toBe("File Explorer");
  expect(editorName("finder", "linux")).toBe("Files");
  expect(editorName("cursor", "win32")).toBe("Cursor");
  expect(editorName("vscode", "linux")).toBe("VS Code");
  expect(editorName("zed", "darwin")).toBe("Zed");
});
