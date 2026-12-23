export const EDITOR_NAMES = {
  cursor: "Cursor",
  vscode: "VS Code",
  zed: "Zed",
  finder: "Finder",
} as const;

export function fileManagerName(platform: string): string {
  if (platform === "darwin") return "Finder";
  return platform === "win32" ? "File Explorer" : "Files";
}

export type ExternalEditor = keyof typeof EDITOR_NAMES;
