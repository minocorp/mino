export function fileName(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1) || path;
}

export function fileFolder(path: string): string {
  const slash = path.lastIndexOf("/");
  return slash >= 0 ? path.slice(0, slash) : "";
}
