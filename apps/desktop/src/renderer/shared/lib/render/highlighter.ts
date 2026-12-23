import { bundledLanguages, createHighlighter, type Highlighter } from "shiki";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";

let highlighterPromise: Promise<Highlighter> | null = null;
const loadedLangs = new Set<string>();

export const HIGHLIGHT_THEME = "mino-css";

const CSS_THEME = {
  name: HIGHLIGHT_THEME,
  type: "dark" as const,
  colors: {
    "editor.background": "transparent",
    "editor.foreground": "var(--mino-foreground)",
  },
  tokenColors: [
    { scope: ["comment", "punctuation.definition.comment"], settings: { foreground: "var(--mino-syntax-comment)" } },
    {
      scope: ["keyword", "storage", "storage.type", "keyword.control", "keyword.operator"],
      settings: { foreground: "var(--mino-syntax-keyword)" },
    },
    { scope: ["string", "string.quoted", "string.template"], settings: { foreground: "var(--mino-syntax-string)" } },
    {
      scope: ["constant", "constant.numeric", "constant.language", "variable.other.constant"],
      settings: { foreground: "var(--mino-syntax-constant)" },
    },
    {
      scope: ["entity.name.function", "support.function", "meta.function-call"],
      settings: { foreground: "var(--mino-syntax-function)" },
    },
    {
      scope: ["entity.name.type", "entity.name.class", "support.type", "entity.name.struct"],
      settings: { foreground: "var(--mino-syntax-type)" },
    },
    { scope: ["entity.name.tag", "support.class.component"], settings: { foreground: "var(--mino-syntax-tag)" } },
  ],
};

export function getHighlighter(): Promise<Highlighter> {
  if (!highlighterPromise) {
    highlighterPromise = createHighlighter({
      themes: [CSS_THEME],
      langs: [],
      engine: createJavaScriptRegexEngine({ forgiving: true }),
    });
  }
  return highlighterPromise;
}

export async function ensureLang(hl: Highlighter, rawLang: string): Promise<string> {
  const norm = normalizeLang(rawLang);
  if (!norm || norm === "text") return "text";
  if (loadedLangs.has(norm)) return norm;
  if (!(norm in bundledLanguages)) return "text";
  try {
    await hl.loadLanguage(norm as keyof typeof bundledLanguages);
    loadedLangs.add(norm);
    return norm;
  } catch {
    return "text";
  }
}

function normalizeLang(input: string): string {
  const clean = input.trim().toLowerCase().split(/\s+/)[0] ?? "";
  const aliases: Record<string, string> = {
    rs: "rust",
    ts: "typescript",
    tsx: "tsx",
    js: "javascript",
    jsx: "jsx",
    py: "python",
    sh: "bash",
    zsh: "bash",
    shell: "bash",
    yml: "yaml",
    md: "markdown",
    dockerfile: "docker",
    "c++": "cpp",
    "c#": "csharp",
    rb: "ruby",
    kt: "kotlin",
    tf: "hcl",
    proto: "protobuf",
  };
  return aliases[clean] ?? clean;
}

export function langFromPath(filePath: string): string {
  const base = filePath.split("/").pop()?.toLowerCase() ?? "";
  if (base === "dockerfile") return "docker";
  if (base === "makefile") return "makefile";
  const ext = base.includes(".") ? (base.split(".").pop() ?? "") : "";
  return normalizeLang(ext);
}
