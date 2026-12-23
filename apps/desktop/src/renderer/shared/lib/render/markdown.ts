import katex from "katex";
import { Marked, type Token, type TokenizerAndRendererExtension, type Tokens } from "marked";

import { fileReferenceOfLink, isFileReference } from "@/shared/lib/fileReference";
import { ensureLang, getHighlighter, HIGHLIGHT_THEME } from "./highlighter";
import type { RenderedMdBlock } from "./types";

const HTML_COMMENT = /<!--[\s\S]*?-->/g;
const HARMLESS_TAG = /&lt;(\/?(?:b|br|code|em|i|kbd|s|strong|sub|sup|u)\s*\/?)&gt;/gi;

const INLINE_MATH = /^\$(?!\s)([^$\n]+?)(?<!\s)\$(?![\w$])/;

const inlineMath: TokenizerAndRendererExtension = {
  name: "inlineMath",
  level: "inline",
  start: (source) => source.indexOf("$"),
  tokenizer(source) {
    const match = INLINE_MATH.exec(source);
    return match ? { type: "inlineMath", raw: match[0], text: match[1] } : undefined;
  },
  renderer: ({ text }) => katex.renderToString(text, { displayMode: false, throwOnError: false }),
};

const marked = new Marked({
  gfm: true,
  extensions: [inlineMath],
  renderer: {
    html: ({ text }) => escapeHtml(text.replace(HTML_COMMENT, "")).replace(HARMLESS_TAG, "<$1>"),
    codespan: ({ text }) => (isFileReference(text) ? `<code${fileAttribute(text)}>${escapeHtml(text)}</code>` : false),
    link({ href, tokens }) {
      const file = fileReferenceOfLink(href);
      return file !== null && `<a href="#"${fileAttribute(file)}>${this.parser.parseInline(tokens)}</a>`;
    },
  },
});

const MAX_CACHE = 800;
const blockCache = new Map<string, RenderedMdBlock>();

function cacheSet(key: string, value: RenderedMdBlock): void {
  if (blockCache.size >= MAX_CACHE) {
    const first = blockCache.keys().next().value;
    if (first !== undefined) blockCache.delete(first);
  }
  blockCache.set(key, value);
}

export async function renderMarkdown(text: string): Promise<RenderedMdBlock[]> {
  const tokens = marked.lexer(text);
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
            ? `<pre class="shiki"><code>${escapeHtml(codeTok.text)}</code></pre>`
            : hl.codeToHtml(codeTok.text, { lang: resolved, theme: HIGHLIGHT_THEME });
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
      rendered = { kind: "html", key, html: marked.parser([token as Token]) };
    }

    cacheSet(key, rendered);
    blocks.push(rendered);
  }
  return blocks;
}

function hashString(str: string): string {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function fileAttribute(reference: string): string {
  return ` data-file="${escapeHtml(reference).replaceAll('"', "&quot;")}"`;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
