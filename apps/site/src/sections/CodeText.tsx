import css from "./CodeText.module.css";

const TOKENS =
  /(?<string>"[^"]*")|(?<keyword>\b(?:import|type|from|export|interface|function|const|let|for|of|return)\b)|(?<kind>\b(?:number|[A-Z]\w+)\b)|(?<call>\b\w+(?=\())/g;

export function CodeText({ text }: { text: string }) {
  const parts = [];
  let end = 0;
  for (const match of text.matchAll(TOKENS)) {
    const [name] = Object.entries(match.groups ?? {}).find(([, value]) => value !== undefined) ?? [""];
    parts.push(text.slice(end, match.index), <span class={css[name]}>{match[0]}</span>);
    end = match.index + match[0].length;
  }
  parts.push(text.slice(end));
  return <code class={css.code}>{parts}</code>;
}
