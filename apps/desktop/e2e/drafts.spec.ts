import { expect, type Page, test } from "@playwright/test";

import { type LaunchedApp, launchMockApp } from "./support/app";

let launched: LaunchedApp;
let page: Page;

test.beforeEach(async () => {
  launched = await launchMockApp();
  page = launched.page;
  await page.getByTestId("session-row-s-running").click();
});

test.afterEach(() => launched.close());

const editor = () => page.getByTestId("composer-editor");

async function writeDraft(): Promise<void> {
  await editor().click();
  await page.keyboard.type("<b>first</b> line");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("see @conn");
  await page.getByRole("option", { name: "connection.rs" }).waitFor();
  await page.keyboard.press("Enter");
}

async function expectDraft(): Promise<void> {
  await expect(editor()).toContainText("<b>first</b> line");
  await expect(editor().locator(".mino-mention")).toHaveText("@connection.rs");
}

test("a draft survives switching sessions", async () => {
  await writeDraft();
  await page.getByTestId("session-row-s-idle").click();
  await expect(editor()).toHaveText("");
  await page.getByTestId("session-row-s-running").click();
  await expectDraft();
});

test("a draft survives a reload", async () => {
  await writeDraft();
  await page.waitForFunction(() => localStorage.getItem("mino-desktop-drafts-v1")?.includes("mention"));
  await page.reload();
  await page.getByTestId("session-row-s-running").click();
  await expectDraft();
});

test("moving the cursor away closes the suggestions", async () => {
  await editor().click();
  await page.keyboard.type("see @conn");
  const suggestion = page.getByRole("option", { name: "connection.rs" });
  await suggestion.waitFor();
  await expect(editor()).toHaveAttribute("aria-activedescendant", /.+/);
  await page.keyboard.press("Home");
  await expect(suggestion).toBeHidden();
  await expect(editor()).not.toHaveAttribute("aria-activedescendant", /.+/);
  await expect(editor()).toHaveText("see @conn");
});
