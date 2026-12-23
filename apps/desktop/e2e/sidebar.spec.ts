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
  await expect(page.getByRole("status")).toContainText("Archived");
  await page.getByTestId("toggle-diff-mode").click({ timeout: 2000 });
  await page.getByTestId("btn-send").click({ timeout: 2000 });
});

const heading = (title: string) => page.getByTestId("top-bar").getByText(title);

test("holding the command key numbers the rows and keeps the numbers while switching", async () => {
  await row("s-idle").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Mark as Unread" }).click();
  const rowNumber = (id: string) => page.locator(`[data-session-key$="${id}"] kbd`);

  await page.keyboard.down("Meta");
  await expect(rowNumber("s-question")).toHaveText("1");
  await expect(rowNumber("s-idle")).toHaveText("2");
  await expect(rowNumber("s-running")).toHaveText("3");
  await expect(rowNumber("s-idle")).toHaveCSS("opacity", "1");

  await page.keyboard.press("2");
  await expect(row("s-idle")).toHaveAttribute("aria-current", "true");
  await page.keyboard.press("1");
  await expect(row("s-question")).toHaveAttribute("aria-current", "true");
  await page.keyboard.press("3");
  await expect(row("s-running")).toHaveAttribute("aria-current", "true");

  await page.keyboard.up("Meta");
  await expect(rowNumber("s-idle")).toHaveCount(0);
});

test("numbers work with the sidebar hidden and from search, but not behind a dialog", async () => {
  await page.keyboard.press("Meta+b");
  await expect(page.getByTestId("sidebar")).toHaveCount(0);
  await page.keyboard.press("Meta+2");
  await expect(heading("Electron Zero-FFI Desktop")).toBeVisible();

  await page.keyboard.press("Meta+k");
  await expect(page.getByTestId("command-palette")).toBeVisible();
  await page.keyboard.press("Meta+1");
  await expect(page.getByTestId("command-palette")).toHaveCount(0);
  await expect(heading("Archive & Pin RPCs")).toBeVisible();

  await page.keyboard.press("Meta+,");
  await page.keyboard.press("Meta+2");
  await expect(heading("Archive & Pin RPCs")).toBeVisible();
});

test("the menu opens a session by number", async () => {
  await launched.app.evaluate(({ Menu, BrowserWindow }) => {
    const view = Menu.getApplicationMenu()?.items.find((item) => item.label === "View");
    const numbers = view?.submenu?.items.find((item) => item.label === "Go to Session");
    numbers?.submenu?.items[1]?.click(undefined, BrowserWindow.getAllWindows()[0]);
  });
  await expect(row("s-running")).toHaveAttribute("aria-current", "true");
});

test("rows show the pull request instead of the project when grouped by status", async () => {
  const idle = page.locator("[data-session-key]", { has: row("s-idle") });
  await expect(idle.getByRole("img", { name: "Pull request #28, merged" })).toBeVisible();
  await expect(idle).not.toContainText("mino");
  await page.getByLabel("Customize Sidebar").click({ force: true });
  await page.getByRole("menuitem", { name: "None" }).click();
  await expect(idle).toContainText("mino");
});

test("hovering a row archives it in one click, and undo brings it back", async () => {
  await row("s-idle").hover();
  await page.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(row("s-idle")).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(row("s-idle")).toBeVisible();
});

test("working sessions keep their pull request on hover and offer no quick archive", async () => {
  const running = page.locator("[data-session-key]", { has: row("s-running") });
  await row("s-running").hover();
  await expect(running.getByLabel("Session actions")).toBeVisible();
  await expect(running.getByRole("img", { name: "Pull request #35, draft" })).toBeVisible();
  await expect(running.getByRole("button", { name: "Archive", exact: true })).toHaveCount(0);
});
