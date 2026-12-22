import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron, expect, test } from "@playwright/test";

const MAIN_ENTRY = fileURLToPath(new URL("../out/main/index.js", import.meta.url));
const DAEMON_BIN = fileURLToPath(new URL("../../../target/debug/mino-daemon", import.meta.url));

test("connects Electron Main directly to a real isolated mino-daemon over Unix socket", async () => {
  const minoHome = mkdtempSync(path.join(os.tmpdir(), "mino-e2e-"));
  const daemon = spawn(DAEMON_BIN, [], {
    env: { ...process.env, MINO_HOME: minoHome },
    stdio: "ignore",
  });

  // Give daemon a moment to bind mino.sock
  await new Promise((r) => setTimeout(r, 400));

  const userDataDir = mkdtempSync(path.join(os.tmpdir(), "mino-e2e-real-ud-"));
  const app = await electron.launch({
    args: [`--user-data-dir=${userDataDir}`, MAIN_ENTRY],
    env: {
      ...process.env,
      MINO_HOME: minoHome,
      MINO_DAEMON_BIN: DAEMON_BIN,
    },
  });

  try {
    const page = await app.firstWindow();
    await page.waitForSelector('[data-testid="top-bar"]');

    // Wait for local daemon connection status to appear in Settings
    await page.locator('[data-testid="btn-settings"]').click();
    await expect(page.locator('[data-testid="settings-modal"]')).toContainText(/Running · PID \d+/, {
      timeout: 10_000,
    });
  } finally {
    await app.close();
    daemon.kill("SIGTERM");
    rmSync(minoHome, { recursive: true, force: true });
    rmSync(userDataDir, { recursive: true, force: true });
  }
});
