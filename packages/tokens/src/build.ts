import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { readSource, resolve } from "./color";
import { checkContrast, MINIMUM } from "./contrast";
import { CSS_PATH, css } from "./css";
import { increaseContrast } from "./high-contrast";
import { CATALOG_PATH, ios } from "./ios";
import { mapModes } from "./modes";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const TOKENS = new URL("../tokens/", import.meta.url);

const light = await readSource(new URL("light.json", TOKENS));
const dark = await readSource(new URL("dark.json", TOKENS));
const sources = {
  light,
  dark,
  "light-hc": increaseContrast(light, MINIMUM["light-hc"]),
  "dark-hc": increaseContrast(dark, MINIMUM["dark-hc"]),
};
const palettes = mapModes(sources, resolve);
const outputs = new Map([[CSS_PATH, css(sources)], ...ios(palettes)]);

const problems = checkContrast(palettes);
if (process.argv.includes("--check")) {
  problems.push(...(await staleOutputs(outputs)).map((path) => `${path} is out of date, run mise run tokens`));
} else {
  await writeOutputs(outputs);
}

for (const problem of problems) console.error(problem);
process.exitCode = problems.length > 0 ? 1 : 0;

async function writeOutputs(files: Map<string, string>) {
  await rm(join(ROOT, CATALOG_PATH), { recursive: true, force: true });
  for (const [path, content] of files) {
    await mkdir(dirname(join(ROOT, path)), { recursive: true });
    await writeFile(join(ROOT, path), content);
  }
}

async function staleOutputs(files: Map<string, string>): Promise<string[]> {
  const stale: string[] = [];
  for (const [path, content] of files) {
    const current = await readFile(join(ROOT, path), "utf8").catch(() => undefined);
    if (current !== content) stale.push(path);
  }
  const present = await readdir(join(ROOT, CATALOG_PATH), { recursive: true }).catch(() => []);
  for (const entry of present) {
    const path = join(CATALOG_PATH, entry);
    if (entry.endsWith(".json") && !files.has(path)) stale.push(path);
  }
  return stale;
}
