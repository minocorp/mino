import { expect, type Page, test } from "@playwright/test";

import { type LaunchedApp, launchMockApp } from "./support/app";

let launched: LaunchedApp;
let page: Page;

test.beforeEach(async () => {
  launched = await launchMockApp();
  page = launched.page;
});

test.afterEach(() => launched.close());

const row = (id: string) => page.getByTestId(`session-row-${id}`);

test("right-clicking a row acts on that session", async () => {
  await row("s-idle").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Rename" }).click();
  await expect(page.getByLabel("Session name")).toBeFocused();
  await page.keyboard.type("Renamed");
  await page.keyboard.press("Enter");
  await expect(row("s-idle")).toContainText("Renamed");
});

test("empty sidebar space has no menu", async () => {
  const box = await page.getByTestId("sidebar").boundingBox();
  if (!box) throw new Error("The sidebar is not visible");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height - 120, { button: "right" });
  await expect(page.getByRole("menu")).toHaveCount(0);
});

test("row actions are reachable from the keyboard", async () => {
  await row("s-running").focus();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Session actions")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Archive" })).toBeVisible();
});

test("toasts leave the composer and the side panel clickable", async () => {
  await row("s-running").click();
  await page.getByTestId("btn-open-panel").click();
  await row("s-idle").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Archive" }).click();
  await expect(page.locator('[data-slot="toast"]')).toContainText("Archived");
  await page.getByTestId("toggle-diff-mode").click({ timeout: 2000 });
  await page.getByTestId("btn-send").click({ timeout: 2000 });
});
