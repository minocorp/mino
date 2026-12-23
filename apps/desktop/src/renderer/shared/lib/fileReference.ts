import { fileName } from "./path";

export interface FileReference {
  path: string;
  line: number | null;
}

const LOCATION = /(?::(\d+)(?::\d+)?(?:-\d+(?::\d+)?)?|#L(\d+)(?:C\d+)?(?:-L?\d+(?:C\d+)?)?)$/;
const NOT_IN_PATHS = /[\s"'`<>|*?{}$,;=]|:\/\//;
const EXTENSION = /[^.]\.([a-z][a-z\d]{0,9})$/i;
const URL_SCHEME = /^(?!file:|[a-z]:[\\/])[a-z][a-z\d+-]*:/i;
const KNOWN_EXTENSIONS = new Set(
  (
    "astro bash bat c cc cfg cjs conf cpp cs css csv cts dart ex exs fish gif go gradle graphql h hpp html ini ipynb " +
    "java jpeg jpg js json jsonc jsonl jsx kt kts less lock lua m md mdx mjs mm mts php plist png proto ps1 py rb rs " +
    "sass scala scss sh sql svelte svg swift tf toml ts tsx txt vue webp xml yaml yml zig zsh"
  ).split(" "),
);

export function parseFileReference(text: string): FileReference {
  const location = LOCATION.exec(text);
  const path = location ? text.slice(0, location.index) : text;
  return {
    path: path
      .replace(/^file:\/\//, "")
      .replaceAll("\\", "/")
      .replace(/^(?:\.\/)+/, ""),
    line: location ? Number(location[1] ?? location[2]) : null,
  };
}

export function isFileReference(code: string): boolean {
  if (NOT_IN_PATHS.test(code)) return false;
  const { path } = parseFileReference(code);
  const extension = EXTENSION.exec(fileName(path))?.[1];
  return extension !== undefined && (path.includes("/") || KNOWN_EXTENSIONS.has(extension.toLowerCase()));
}

export function fileReferenceOfLink(href: string): string | null {
  if (!href || href.startsWith("#") || href.startsWith("//") || URL_SCHEME.test(href)) return null;
  try {
    return decodeURI(href);
  } catch {
    return href;
  }
}
