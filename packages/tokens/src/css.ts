import { type Source, toCss } from "./color";
import type { Mode } from "./modes";

export const CSS_PATH = "packages/ui/src/styles/tokens.css";

export function css(sources: Record<Mode, Source>): string {
  return [
    block(":root", sources.light),
    "",
    block(".dark", sources.dark),
    "",
    "@media (prefers-contrast: more) {",
    indent(block(":root", changes(sources.light, sources["light-hc"]))),
    "",
    indent(block(".dark", changes(sources.dark, sources["dark-hc"]))),
    "}",
    "",
  ].join("\n");
}

function block(selector: string, source: Source): string {
  const lines = [...source].map(([name, value]) => `  --${name}: ${typeof value === "string" ? `var(--${value})` : toCss(value)};`);
  return [`${selector} {`, ...lines, "}"].join("\n");
}

function changes(base: Source, next: Source): Source {
  return new Map([...next].filter(([name, value]) => JSON.stringify(base.get(name)) !== JSON.stringify(value)));
}

function indent(text: string): string {
  return text
    .split("\n")
    .map((line) => `  ${line}`)
    .join("\n");
}
