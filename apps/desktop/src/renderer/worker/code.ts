import { ensureLang, getHighlighter, HIGHLIGHT_THEME, langFromPath } from "./highlighter";
import type { CodeSpan } from "./types";

const HIGHLIGHTED_MAX_CHARS = 200_000;
const HIGHLIGHTED_LINE_MAX_CHARS = 1_000;

function linesOf(text: string): string[] {
  const lines = text.split(/\r?\n/);
  if (lines.length > 1 && lines.at(-1) === "") lines.pop();
  return lines;
}

export async function highlightCode(path: string, text: string): Promise<CodeSpan[][]> {
  const lines = linesOf(text);
  const plain = lines.map((line) => [{ text: line }]);
  if (text.length > HIGHLIGHTED_MAX_CHARS) return plain;

  const highlighter = await getHighlighter();
  const lang = await ensureLang(highlighter, langFromPath(path));
  if (lang === "text") return plain;

  const tokens = highlighter.codeToTokensBase(lines.join("\n"), {
    lang: lang as never,
    theme: HIGHLIGHT_THEME as never,
    tokenizeMaxLineLength: HIGHLIGHTED_LINE_MAX_CHARS,
  });
  return tokens.map((line) => line.map(({ content, color }) => ({ text: content, color })));
}
