import { expect, test } from "bun:test";

import { renderMarkdown } from "./markdown";

async function htmlOf(text: string): Promise<string> {
  const blocks = await renderMarkdown(text);
  return blocks.map((block) => ("html" in block ? block.html : "")).join("");
}

test("shows raw html as text", async () => {
  const html = await htmlOf('Look <img src=x onerror="alert(1)"> here\n\n<script>alert(1)</script>');
  expect(html).not.toContain("<img");
  expect(html).not.toContain("<script");
  expect(html).toContain("&lt;img");
});

test("keeps harmless inline tags without attributes", async () => {
  expect(await htmlOf("Press <kbd>K</kbd><br>twice")).toContain("<kbd>K</kbd><br>twice");
  expect(await htmlOf('<kbd style="position:fixed">K</kbd>')).toContain("&lt;kbd style");
});

test("drops html comments", async () => {
  expect(await htmlOf("before <!-- hidden --> after")).not.toContain("hidden");
});

test("leaves dollar signs in code, variables, and prices alone", async () => {
  expect(await htmlOf("run `echo $HOME:$PATH`")).toContain("<code>echo $HOME:$PATH</code>");
  for (const text of ["set $HOME and $PATH first", "from $5 to $10", "$5/$10 a month", "it costs \\$5 or 6$"]) {
    expect(await htmlOf(text)).not.toContain("katex");
  }
});

test("renders inline math", async () => {
  expect(await htmlOf("so $x^2 + 1$ grows")).toContain("katex");
  expect(await htmlOf("and $2x$.")).toContain("katex");
});
