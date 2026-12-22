import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron, expect, test } from "@playwright/test";

const MAIN_ENTRY = fileURLToPath(new URL("../out/main/index.js", import.meta.url));

async function launchMockApp() {
  const userDataDir = mkdtempSync(path.join(os.tmpdir(), "mino-e2e-ud-"));
  const app = await electron.launch({
    args: [`--user-data-dir=${userDataDir}`, MAIN_ENTRY],
    env: {
      ...process.env,
      MINO_MOCK: "1",
    },
  });
  const page = await app.firstWindow();
  await page.waitForSelector('[data-testid="top-bar"]');
  const close = async () => {
    await app.close();
    rmSync(userDataDir, { recursive: true, force: true });
  };
  return { app, page, close };
}

test.describe("mino Desktop E2E (Chrome, IME, Review, Preview Leak, Memory Stress)", () => {
  test("renders 40px chrome, navigates sessions, switches modes, and tears down Preview WebContents cleanly", async () => {
    const { page, close } = await launchMockApp();
    try {
      const topBarBox = await page.locator('[data-testid="top-bar"]').boundingBox();
      expect(topBarBox?.height).toBe(40);

      // Select running session and verify zero overlapping virtual rows after async Shiki/KaTeX render
      await page.locator('[data-testid="session-row-s-running"]').click();
      await expect(page.locator('[data-testid="virtual-transcript-list"]')).toBeVisible();
      await expect(page.locator('[data-testid="queued-pill"]')).toBeVisible();
      await page.waitForSelector(".mino-code-html pre.shiki");
      await page.waitForTimeout(200);

      const overlapCount = await page.evaluate(() => {
        const rows = [...document.querySelectorAll('[data-testid="virtual-row"]')]
          .map((el) => ({ idx: Number((el as HTMLElement).dataset.index), rect: el.getBoundingClientRect() }))
          .sort((a, b) => a.idx - b.idx);
        let overlaps = 0;
        for (let i = 0; i < rows.length - 1; i++) {
          if (rows[i].rect.bottom > rows[i + 1].rect.top + 1) overlaps++;
        }
        return overlaps;
      });
      expect(overlapCount).toBe(0);

      // Open ⌘K Command Palette and switch theme
      await page.locator('[data-testid="btn-open-cmdk"]').click();
      await expect(page.locator('[data-testid="command-palette"]')).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.locator('[data-testid="command-palette"]')).toBeHidden();

      // Open Settings modal, switch to Appearance tab, and toggle light + dark
      await page.locator('[data-testid="btn-settings"]').click();
      await expect(page.locator('[data-testid="settings-modal"]')).toBeVisible();
      await page.locator('[data-testid="settings-modal"] nav button', { hasText: /^Appearance$/i }).click();
      await page.locator('[data-testid="settings-modal"] button', { hasText: /^light$/i }).click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
      await page.locator('[data-testid="settings-modal"] button', { hasText: /^dark$/i }).click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
      await page.locator('[data-testid="settings-modal"]').click({ position: { x: 5, y: 5 } });

      // Open Side Panel & Browser Preview tab, then close it and assert zero zombie WebContents
      await page.locator('[data-testid="btn-open-panel"]').click();
      await page.locator('[data-testid="btn-add-panel-tab"]').click();
      await page.locator('[data-testid="menu-add-preview"]').click();
      const previewTab = page.locator('[data-testid^="panel-tab-preview-"]');
      await expect(previewTab).toBeVisible();

      const closePreviewBtn = page.locator('[data-testid^="close-tab-preview-"]');
      await closePreviewBtn.click();
      await expect(previewTab).toHaveCount(0);

      const diag = await page.evaluate(() => window.mino?.diagnostics());
      expect(diag?.previewCount).toBe(0);
      expect(diag?.webContentsCount).toBe(1);
    } finally {
      await close();
    }
  });

  test("handles Korean IME composition without premature submit or duplicate characters", async () => {
    const { page, close } = await launchMockApp();
    try {
      await page.locator('[data-testid="session-row-s-idle"]').click();
      const editor = page.locator('[data-testid="composer-editor"]');
      await editor.click();

      // Simulate Enter pressed WHILE Korean IME is still composing (isComposing = true)
      await page.evaluate(() => {
        const el = document.querySelector('[data-testid="composer-editor"]') as HTMLElement;
        el.focus();
        el.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true, data: "" }));
        document.execCommand("insertText", false, "한글 테스트");
        el.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Enter",
            code: "Enter",
            keyCode: 229,
            isComposing: true,
            bubbles: true,
            cancelable: true,
          }),
        );
        el.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "한글 테스트" }));
      });

      // Must NOT have submitted during IME composition
      await expect(editor).toContainText("한글 테스트");

      // Now press real Enter (not composing) to submit cleanly
      await page.keyboard.press("Enter");
      await expect(page.locator('[data-testid="conversation-scroll"]')).toContainText("한글 테스트");
    } finally {
      await close();
    }
  });

  test("supports Unified/Split diff toggle and sending inline review comments back to session", async () => {
    const { page, close } = await launchMockApp();
    try {
      await page.locator('[data-testid="session-row-s-running"]').click();
      await page.locator('[data-testid="btn-open-panel"]').click();
      await expect(page.locator('[data-testid="review-panel"]')).toBeVisible();

      // Toggle Split view and back to Unified
      await page.locator('[data-testid="toggle-diff-mode"]').click();
      await expect(page.locator('[data-testid="toggle-diff-mode"]')).toHaveText("Unified");
      await page.locator('[data-testid="toggle-diff-mode"]').click();
      await expect(page.locator('[data-testid="toggle-diff-mode"]')).toHaveText("Split");

      // Add inline comment on a diff line and send review packet
      const firstCommentBtn = page.locator('[data-testid^="comment-line-"]').first();
      await firstCommentBtn.click({ force: true });
      await expect(page.locator('[data-testid="inline-comment-box"]')).toBeVisible();
      await page.locator('[data-testid="inline-comment-box"] input').fill("Guard empty origin cleanly");
      await page.locator('[data-testid="save-inline-comment"]').click();

      await expect(page.locator('[data-testid="review-packet-bar"]')).toBeVisible();
      await page.locator('[data-testid="send-review-packet"]').click();
      await expect(page.locator('[data-testid="review-packet-bar"]')).toBeHidden();
      await expect(page.locator('[data-testid="conversation-scroll"]')).toContainText("Guard empty origin cleanly");
    } finally {
      await close();
    }
  });

  test("keeps O(1) DOM and bounded RSS/Heap under 200-session & 120-turn stress", async () => {
    const { page, close } = await launchMockApp();
    try {
      // Seed 200 sessions and 120 turns (240 blocks) on stress-0
      await page.evaluate(() => {
        window.__minoMock?.seedStress(200, 120);
      });

      await page.locator('[data-testid="session-row-stress-0"]').click();
      await page.waitForSelector('[data-testid="virtual-row"]');

      const mountedRows = await page.locator('[data-testid="virtual-row"]').count();
      expect(mountedRows).toBeGreaterThan(0);
      expect(mountedRows).toBeLessThan(80);

      // Cycle through 12 sessions to exercise LRU eviction
      for (let i = 1; i <= 12; i++) {
        await page.locator(`[data-testid="session-row-stress-${i}"]`).click();
      }
      await page.locator('[data-testid="session-row-stress-0"]').click();

      const metrics = await page.evaluate(async () => {
        const diag = await window.mino?.diagnostics();
        const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
        return {
          rssMb: diag ? Math.round(diag.rssBytes / (1024 * 1024)) : 0,
          heapMb: mem ? Math.round(mem.usedJSHeapSize / (1024 * 1024)) : 0,
          webContentsCount: diag?.webContentsCount ?? 0,
        };
      });

      console.log("[Stress Gate Metrics]", { mountedRows, ...metrics });
      expect(metrics.webContentsCount).toBe(1);
      expect(metrics.rssMb).toBeLessThan(380);
      expect(metrics.heapMb).toBeLessThan(120);
    } finally {
      await close();
    }
  });
});
