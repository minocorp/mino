import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron, type ElectronApplication, type Page } from "@playwright/test";

const MAIN_ENTRY = fileURLToPath(new URL("../../out/main/index.js", import.meta.url));
const QUIET_HOOK = fileURLToPath(new URL("./quiet.cjs", import.meta.url));
const HOOKS = process.env.MINO_E2E_SHOW === "1" ? [] : ["-r", QUIET_HOOK];

export interface LaunchedApp {
  app: ElectronApplication;
  page: Page;
  close: () => Promise<void>;
}

export function scratchFolder(name: string): string {
  return mkdtempSync(path.join(os.tmpdir(), `mino-e2e-${name}-`));
}

export async function launchApp(env: Record<string, string>): Promise<LaunchedApp> {
  const userDataDir = scratchFolder("ud");
  const app = await electron.launch({
    args: [...HOOKS, `--user-data-dir=${userDataDir}`, MAIN_ENTRY],
    env: { ...(process.env as Record<string, string>), ...env },
  });
  const page = await app.firstWindow();
  await page.getByTestId("top-bar").waitFor();
  const close = async () => {
    await app.close();
    rmSync(userDataDir, { recursive: true, force: true });
  };
  return { app, page, close };
}

export function launchMockApp(): Promise<LaunchedApp> {
  return launchApp({ MINO_MOCK: "1" });
}
