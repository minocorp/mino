import path from "node:path";

function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

export function imageNameOf(url: string, extension: string): string {
  const { protocol, pathname } = new URL(url);
  const last = protocol === "data:" ? "" : decode(path.posix.basename(pathname));
  const name = path.posix.parse(last.replaceAll(/[/\\:]/g, "-")).name;
  return `${name || "image"}.${extension}`;
}
