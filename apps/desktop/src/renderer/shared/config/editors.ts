export const EXTERNAL_EDITORS = ["cursor", "vscode", "zed", "finder"] as const;

export type ExternalEditor = (typeof EXTERNAL_EDITORS)[number];

export function fileManagerName(platform: string): string {
  if (platform === "darwin") return "Finder";
  return platform === "win32" ? "File Explorer" : "Files";
}

export function editorName(editor: ExternalEditor, platform: string): string {
  switch (editor) {
    case "cursor":
      return "Cursor";
    case "vscode":
      return "VS Code";
    case "zed":
      return "Zed";
    case "finder":
      return fileManagerName(platform);
  }
}
