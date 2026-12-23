export const EDITOR_NAMES = {
  cursor: "Cursor",
  vscode: "VS Code",
  zed: "Zed",
  finder: "Finder",
} as const;

export type ExternalEditor = keyof typeof EDITOR_NAMES;
