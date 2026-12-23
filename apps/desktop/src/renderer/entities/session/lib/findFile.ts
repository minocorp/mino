import type { FileList } from "@mino/proto";

export type FoundFile = { kind: "file"; path: string } | { kind: "list"; query: string };

export function pathInFolder(path: string, folder: string): string {
  const root = `${folder.replaceAll("\\", "/")}/`;
  return `${path}/`.startsWith(root) ? path.slice(root.length) : path;
}

export function findFile(path: string, { folder, paths }: FileList): FoundFile | null {
  const inner = pathInFolder(path, folder).replace(/\/+$/, "");
  if (!inner) return { kind: "list", query: "" };
  if (paths.includes(inner)) return { kind: "file", path: inner };
  if (paths.some((candidate) => candidate.startsWith(`${inner}/`))) return { kind: "list", query: `${inner}/` };

  const matches = paths.filter((candidate) => candidate.endsWith(`/${inner}`));
  if (matches.length === 0) return null;
  return matches.length === 1 ? { kind: "file", path: matches[0] } : { kind: "list", query: inner };
}
