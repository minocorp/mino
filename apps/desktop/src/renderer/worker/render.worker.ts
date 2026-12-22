import { diffWordsWithSpace } from "diff";
import katex from "katex";
import { marked, type Token, type Tokens } from "marked";
import { bundledLanguages, createHighlighter, type Highlighter } from "shiki";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";

export type RenderedMdBlock =
  | { kind: "html"; key: string; html: string }
  | { kind: "code"; key: string; lang: string; raw: string; html: string }
  | { kind: "mermaid"; key: string; code: string }
  | { kind: "math"; key: string; html: string };

export interface DiffSpan {
  text: string;
  changed?: boolean;
  color?: string;
}

export interface ParsedDiffLine {
  kind: "context" | "add" | "del" | "hunk";
  oldLine: number | null;
  newLine: number | null;
  text: string;
  spans: DiffSpan[];
}

export interface SplitDiffRow {
  left: ParsedDiffLine | null;
  right: ParsedDiffLine | null;
}

export interface ParsedFileDiff {
  path: string;
  added: number;
  removed: number;
  lang: string;
  unified: ParsedDiffLine[];
  split: SplitDiffRow[];
}

type WorkerRequest =
  | { id: number; type: "markdown"; text: string }
  | { id: number; type: "diff"; files: Array<{ path: string; added: number; removed: number; diff: string }> };

type WorkerResponse =
  | { id: number; type: "markdown"; blocks: RenderedMdBlock[] }
  | { id: number; type: "diff"; files: ParsedFileDiff[] };

let highlighterPromise: Promise<Highlighter> | null = null;
const loadedLangs = new Set<string>();
const blockCache = new Map<string, RenderedMdBlock>();
const MAX_CACHE = 800;

const CSS_THEME = {
  name: "mino-css",
  type: "dark" as const,
  colors: {
    "editor.background": "transparent",
    "editor.foreground": "var(--mino-foreground)",
  },
  tokenColors: [
    { scope: ["comment", "punctuation.definition.comment"], settings: { foreground: "var(--mino-syntax-comment)" } },
    { scope: ["keyword", "storage", "storage.type", "keyword.control", "keyword.operator"], settings: { foreground: "var(--mino-syntax-keyword)" } },
    { scope: ["string", "string.quoted", "string.template"], settings: { foreground: "var(--mino-syntax-string)" } },
    { scope: ["constant", "constant.numeric", "constant.language", "variable.other.constant"], settings: { foreground: "var(--mino-syntax-constant)" } },
    { scope: ["entity.name.function", "support.function", "meta.function-call"], settings: { foreground: "var(--mino-syntax-function)" } },
    { scope: ["entity.name.type", "entity.name.class", "support.type", "entity.name.struct"], settings: { foreground: "var(--mino-syntax-type)" } },
    { scope: ["entity.name.tag", "support.class.component"], settings: { foreground: "var(--mino-syntax-tag)" } },
  ],
};

function getHighlighter(): Promise<Highlighter> {
  if (!highlighterPromise) {
    highlighterPromise = createHighlighter({
      themes: [CSS_THEME],
      langs: [],
      engine: createJavaScriptRegexEngine({ forgiving: true }),
    });
  }
  return highlighterPromise;
}

async function ensureLang(hl: Highlighter, rawLang: string): Promise<string> {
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

function langFromPath(filePath: string): string {
  const base = filePath.split("/").pop()?.toLowerCase() ?? "";
  if (base === "dockerfile") return "docker";
  if (base === "makefile") return "makefile";
  const ext = base.includes(".") ? base.split(".").pop() ?? "" : "";
  return normalizeLang(ext);
}

function cacheSet(key: string, value: RenderedMdBlock): void {
  if (blockCache.size >= MAX_CACHE) {
    const first = blockCache.keys().next().value;
    if (first !== undefined) blockCache.delete(first);
  }
  blockCache.set(key, value);
}

async function renderMarkdown(text: string): Promise<RenderedMdBlock[]> {
  const tokens = marked.lexer(text, { gfm: true, breaks: false });
  const blocks: RenderedMdBlock[] = [];
  const hl = await getHighlighter();

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.type === "space") continue;
    const key = `${token.type}:${hashString(token.raw)}`;
    const cached = blockCache.get(key);
    if (cached) {
      blocks.push(cached);
      continue;
    }

    let rendered: RenderedMdBlock;
    if (token.type === "code") {
      const codeTok = token as Tokens.Code;
      const lang = (codeTok.lang ?? "").trim().toLowerCase();
      if (lang === "mermaid") {
        rendered = { kind: "mermaid", key, code: codeTok.text };
      } else if (lang === "math" || lang === "latex" || lang === "tex") {
        rendered = {
          kind: "math",
          key,
          html: katex.renderToString(codeTok.text, { displayMode: true, throwOnError: false }),
        };
      } else {
        const resolved = await ensureLang(hl, lang);
        const html =
          resolved === "text"
            ? `<pre><code>${escapeHtml(codeTok.text)}</code></pre>`
            : hl.codeToHtml(codeTok.text, { lang: resolved, theme: "mino-css" });
        rendered = { kind: "code", key, lang: resolved, raw: codeTok.text, html };
      }
    } else if (token.type === "paragraph" && /^\$\$[\s\S]+\$\$$/.test(token.raw.trim())) {
      const expr = token.raw.trim().slice(2, -2).trim();
      rendered = {
        kind: "math",
        key,
        html: katex.renderToString(expr, { displayMode: true, throwOnError: false }),
      };
    } else {
      const rawHtml = marked.parser([token as Token], { gfm: true });
      const withMath = renderInlineMath(rawHtml);
      rendered = { kind: "html", key, html: withMath };
    }

    cacheSet(key, rendered);
    blocks.push(rendered);
  }
  return blocks;
}

function renderInlineMath(html: string): string {
  return html.replace(/(?<!\\)\$([^$\n]+?)\$/g, (match, expr: string) => {
    if (expr.includes("<") || /^\d/.test(expr.trim())) return match;
    try {
      return katex.renderToString(expr, { displayMode: false, throwOnError: false });
    } catch {
      return match;
    }
  });
}

async function parseFileDiffs(
  files: Array<{ path: string; added: number; removed: number; diff: string }>,
): Promise<ParsedFileDiff[]> {
  const hl = await getHighlighter();
  const results: ParsedFileDiff[] = [];

  for (const file of files) {
    const lang = await ensureLang(hl, langFromPath(file.path));
    const unified = parseUnified(file.diff, hl, lang);
    const split = buildSplitRows(unified);
    results.push({
      path: file.path,
      added: file.added,
      removed: file.removed,
      lang,
      unified,
      split,
    });
  }
  return results;
}

function parseUnified(patch: string, hl: Highlighter, lang: string): ParsedDiffLine[] {
  const rawLines = patch.split("\n");
  const lines: ParsedDiffLine[] = [];
  let oldLn = 0;
  let newLn = 0;

  for (const raw of rawLines) {
    if (
      raw.startsWith("diff --git") ||
      raw.startsWith("index ") ||
      raw.startsWith("--- ") ||
      raw.startsWith("+++ ") ||
      raw.startsWith("\\ No newline")
    ) {
      continue;
    }
    if (raw.startsWith("@@")) {
      const m = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(raw);
      if (m) {
        oldLn = Number(m[1]);
        newLn = Number(m[2]);
      }
      lines.push({
        kind: "hunk",
        oldLine: null,
        newLine: null,
        text: raw,
        spans: [{ text: raw }],
      });
      continue;
    }
    if (raw.startsWith("+")) {
      const text = raw.slice(1);
      lines.push({
        kind: "add",
        oldLine: null,
        newLine: newLn++,
        text,
        spans: highlightLine(hl, lang, text),
      });
    } else if (raw.startsWith("-")) {
      const text = raw.slice(1);
      lines.push({
        kind: "del",
        oldLine: oldLn++,
        newLine: null,
        text,
        spans: highlightLine(hl, lang, text),
      });
    } else if (raw.startsWith(" ") || raw === "") {
      if (raw === "" && lines.length === 0) continue;
      const text = raw.startsWith(" ") ? raw.slice(1) : raw;
      lines.push({
        kind: "context",
        oldLine: oldLn++,
        newLine: newLn++,
        text,
        spans: highlightLine(hl, lang, text),
      });
    }
  }

  annotateWordDiffs(lines);
  return lines;
}

function highlightLine(hl: Highlighter, lang: string, text: string): DiffSpan[] {
  if (!text || lang === "text") return [{ text }];
  try {
    const tokens = hl.codeToTokensBase(text, { lang: lang as never, theme: "mino-css" as never })[0] ?? [];
    if (tokens.length === 0) return [{ text }];
    return tokens.map((t) => ({ text: t.content, color: t.color }));
  } catch {
    return [{ text }];
  }
}

function annotateWordDiffs(lines: ParsedDiffLine[]): void {
  let i = 0;
  while (i < lines.length) {
    if (lines[i].kind !== "del") {
      i++;
      continue;
    }
    const delStart = i;
    while (i < lines.length && lines[i].kind === "del") i++;
    const addStart = i;
    while (i < lines.length && lines[i].kind === "add") i++;
    const pairs = Math.min(addStart - delStart, i - addStart);
    for (let k = 0; k < pairs; k++) {
      const delLine = lines[delStart + k];
      const addLine = lines[addStart + k];
      const parts = diffWordsWithSpace(delLine.text, addLine.text);
      const delSpans: DiffSpan[] = [];
      const addSpans: DiffSpan[] = [];
      for (const part of parts) {
        if (part.removed) {
          delSpans.push({ text: part.value, changed: true });
        } else if (part.added) {
          addSpans.push({ text: part.value, changed: true });
        } else {
          delSpans.push({ text: part.value });
          addSpans.push({ text: part.value });
        }
      }
      delLine.spans = delSpans;
      addLine.spans = addSpans;
    }
  }
}

function buildSplitRows(unified: ParsedDiffLine[]): SplitDiffRow[] {
  const rows: SplitDiffRow[] = [];
  let i = 0;
  while (i < unified.length) {
    const line = unified[i];
    if (line.kind === "hunk" || line.kind === "context") {
      rows.push({ left: line, right: line });
      i++;
      continue;
    }
    const dels: ParsedDiffLine[] = [];
    while (i < unified.length && unified[i].kind === "del") {
      dels.push(unified[i++]);
    }
    const adds: ParsedDiffLine[] = [];
    while (i < unified.length && unified[i].kind === "add") {
      adds.push(unified[i++]);
    }
    const count = Math.max(dels.length, adds.length);
    for (let k = 0; k < count; k++) {
      rows.push({ left: dels[k] ?? null, right: adds[k] ?? null });
    }
  }
  return rows;
}

function hashString(str: string): string {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const req = event.data;
  if (req.type === "markdown") {
    const blocks = await renderMarkdown(req.text);
    const res: WorkerResponse = { id: req.id, type: "markdown", blocks };
    self.postMessage(res);
  } else if (req.type === "diff") {
    const files = await parseFileDiffs(req.files);
    const res: WorkerResponse = { id: req.id, type: "diff", files };
    self.postMessage(res);
  }
};
