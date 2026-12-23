import { fileName } from "@/shared/lib/path";

export interface FolderNode {
  folders: Map<string, FolderNode>;
  files: string[];
}

export type FileRow =
  | { kind: "folder"; path: string; depth: number; isOpen: boolean }
  | { kind: "file"; path: string; depth: number }
  | { kind: "match"; path: string };

const { compare } = new Intl.Collator("en", { numeric: true });

function createFolder(): FolderNode {
  return { folders: new Map(), files: [] };
}

export function buildTree(paths: string[]): FolderNode {
  const root = createFolder();
  for (const path of paths) {
    let folder = root;
    for (const name of path.split("/").slice(0, -1)) {
      let inner = folder.folders.get(name);
      if (!inner) folder.folders.set(name, (inner = createFolder()));
      folder = inner;
    }
    folder.files.push(path);
  }
  return root;
}

export function treeRows(
  { folders, files }: FolderNode,
  openFolders: ReadonlySet<string>,
  parent = "",
  depth = 0,
): FileRow[] {
  const folderRows = [...folders]
    .sort(([a], [b]) => compare(a, b))
    .flatMap(([name, folder]): FileRow[] => {
      const path = `${parent}${name}`;
      const isOpen = openFolders.has(path);
      const row: FileRow = { kind: "folder", path, depth, isOpen };
      return isOpen ? [row, ...treeRows(folder, openFolders, `${path}/`, depth + 1)] : [row];
    });
  const fileRows = files.toSorted(compare).map((path): FileRow => ({ kind: "file", path, depth }));
  return [...folderRows, ...fileRows];
}

function distance(path: string, query: string): number | null {
  const lowerPath = path.toLowerCase();
  const name = fileName(lowerPath);
  if (name.startsWith(query)) return 0;
  if (name.includes(query)) return 1;
  if (lowerPath.startsWith(query)) return 2;
  return lowerPath.includes(query) ? 3 : null;
}

export function matchRows(paths: string[], query: string): FileRow[] {
  const wanted = query.trim().toLowerCase();
  return paths
    .flatMap((path) => {
      const rank = distance(path, wanted);
      return rank === null ? [] : [{ path, rank }];
    })
    .sort((a, b) => a.rank - b.rank || a.path.length - b.path.length || compare(a.path, b.path))
    .map(({ path }) => ({ kind: "match", path }));
}
