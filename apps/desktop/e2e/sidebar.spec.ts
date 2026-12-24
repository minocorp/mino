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
const group = (label: string) => page.getByTestId("sidebar").locator("section").filter({ hasText: label });
const archiveButton = (id: string) =>
  page.locator("[data-session-key]", { has: row(id) }).getByRole("button", { name: "Archive", exact: true });
const nameField = () => page.getByTestId("sidebar").getByLabel("Session name");
const composer = () => page.getByTestId("composer-editor");

const markUnread = (id: string) =>
  page.evaluate((id) => window.__minoMock?.rpc("local", "sessions/unread", { id, unread: true }), id);
const retitle = (id: string, title: string) =>
  page.evaluate((params) => window.__minoMock?.rpc("local", "sessions/rename", params), { id, title });

async function doubleClickInPlace(id: string): Promise<void> {
  const box = await row(id).boundingBox();
  if (!box) throw new Error(`The row of ${id} is not visible`);
  await page.mouse.move(box.x + 60, box.y + box.height / 2);
  await page.mouse.down({ clickCount: 1 });
  await page.mouse.up({ clickCount: 1 });
  await page.waitForTimeout(150);
  await page.mouse.down({ clickCount: 2 });
  await page.mouse.up({ clickCount: 2 });
}

test("right-clicking a row acts on that session", async () => {
  await row("s-idle").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Rename" }).click();
  await expect(page.getByLabel("Session name")).toBeFocused();
  await page.keyboard.type("Renamed");
  await page.keyboard.press("Enter");
  await expect(row("s-idle")).toContainText("Renamed");
});

test("double-clicking a row opens the session and renames it in place", async () => {
  await doubleClickInPlace("s-idle");
  await expect(nameField()).toBeFocused();
  await expect(page.getByTestId("top-bar")).toContainText("Diff Worker");
  await page.keyboard.type("Renamed");
  await page.keyboard.press("Enter");
  await expect(row("s-idle")).toContainText("Renamed");
  await expect(row("s-idle")).toBeFocused();
  await page.keyboard.type("hello");
  await expect(composer()).toHaveText("hello");
});

test("escape and an empty name keep the old name", async () => {
  await doubleClickInPlace("s-idle");
  await page.keyboard.type("Discarded");
  await page.keyboard.press("Escape");
  await expect(row("s-idle")).toContainText("Diff Worker");
  await doubleClickInPlace("s-idle");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Enter");
  await expect(row("s-idle")).toContainText("Diff Worker");
});

test("renaming another session with the keyboard does not open it", async () => {
  await row("s-running").click();
  await row("s-idle").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Rename" }).click();
  await expect(nameField()).toBeFocused();
  await page.keyboard.type("Renamed");
  await page.keyboard.press("Enter");
  await expect(row("s-idle")).toBeFocused();
  await expect(row("s-running")).toHaveAttribute("aria-current", "true");
});

test("double-clicking an unread row renames it where it was", async () => {
  await markUnread("s-idle");
  await expect(group("Finished").getByTestId("session-row-s-idle")).toBeVisible();
  await doubleClickInPlace("s-idle");
  await expect(nameField()).toHaveValue("Diff Worker & Shiki 200+ Langs");
  await expect(group("Finished").getByLabel("Session name")).toBeFocused();
});

test("the list holds still between the clicks of a double-click", async () => {
  await markUnread("s-idle");
  await expect(group("Finished").getByTestId("session-row-s-idle")).toBeVisible();
  await row("s-idle").click();
  await doubleClickInPlace("s-running");
  await expect(nameField()).toHaveValue("Electron Zero-FFI Desktop");
  await expect(group("Idle").getByTestId("session-row-s-idle")).toBeVisible();
});

test("a slow first click does not take the focus from the name", async () => {
  await page.evaluate(() => {
    const block = () => {
      const end = performance.now() + 400;
      while (performance.now() < end);
    };
    window.addEventListener("click", block, { once: true });
  });
  const box = await row("s-idle").boundingBox();
  if (!box) throw new Error("The row is not visible");
  await page.mouse.move(box.x + 60, box.y + box.height / 2);
  await Promise.all([
    page.mouse.down({ clickCount: 1 }),
    page.mouse.up({ clickCount: 1 }),
    page.mouse.down({ clickCount: 2 }),
    page.mouse.up({ clickCount: 2 }),
  ]);
  await expect(nameField()).toBeVisible();
  await page.waitForTimeout(200);
  await expect(nameField()).toBeFocused();
});

test("a name being typed survives the session changing groups", async () => {
  await doubleClickInPlace("s-idle");
  await page.keyboard.type("Half ");
  await markUnread("s-idle");
  await page.keyboard.type("done");
  await expect(nameField()).toHaveValue("Half done");
  await page.keyboard.press("Enter");
  await expect(group("Finished").getByTestId("session-row-s-idle")).toContainText("Half done");
});

test("hiding the sidebar saves the name", async () => {
  await doubleClickInPlace("s-idle");
  await page.keyboard.type("Renamed");
  await page.keyboard.press("ControlOrMeta+b");
  await expect(page.getByTestId("sidebar")).toHaveCount(0);
  await expect(page.getByTestId("top-bar")).toContainText("Renamed");
});

test("leaving an untouched name keeps the title the agent gave meanwhile", async () => {
  await doubleClickInPlace("s-idle");
  await expect(nameField()).toBeFocused();
  await retitle("s-idle", "Agent title");
  await expect(page.getByTestId("top-bar")).toContainText("Agent title");
  await composer().click();
  await expect(row("s-idle")).toContainText("Agent title");
});

test("double-clicking an offline session only opens it", async () => {
  await doubleClickInPlace("s-offline");
  await expect(row("s-offline")).toHaveAttribute("aria-current", "true");
  await expect(nameField()).toHaveCount(0);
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
  await expect(archiveButton("s-running")).toBeFocused();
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

const offer = () => page.getByTestId("conversation-scroll").getByRole("button", { name: "Archive" });
const heading = (title: string) => page.getByTestId("top-bar").getByText(title);

test("holding the command key numbers the rows and keeps the numbers while switching", async () => {
  await row("s-idle").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Mark as Unread" }).click();
  const rowNumber = (id: string) => page.locator(`[data-session-key$="${id}"] kbd`);

  await page.keyboard.down("Meta");
  await expect(rowNumber("s-question")).toHaveText("1");
  await expect(rowNumber("s-running")).toHaveText("2");
  await expect(rowNumber("s-idle")).toHaveText("3");
  await expect(rowNumber("s-idle")).toHaveCSS("opacity", "1");

  await page.keyboard.press("3");
  await expect(row("s-idle")).toHaveAttribute("aria-current", "true");
  await page.keyboard.press("1");
  await expect(row("s-question")).toHaveAttribute("aria-current", "true");
  await page.keyboard.press("2");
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
  await page.getByRole("menuitemradio", { name: "None" }).click();
  await expect(idle).toContainText("mino");
});

test("hovering a row archives it in one click, and undo brings it back", async () => {
  await row("s-idle").hover();
  await archiveButton("s-idle").click();
  await expect(row("s-idle")).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(row("s-idle")).toBeVisible();
});

test("every session on a connected computer archives from its row, and offline ones do not", async () => {
  await row("s-offline").hover();
  await expect(
    page.locator("[data-session-key]", { has: row("s-offline") }).getByLabel("Session actions"),
  ).toBeVisible();
  await expect(archiveButton("s-offline")).toHaveCount(0);
  for (const id of ["s-running", "s-question"]) {
    await row(id).hover();
    await archiveButton(id).click();
    await expect(row(id)).toHaveCount(0);
  }
});

test("grouping by project lists folders that collapse and start sessions", async () => {
  await page.getByLabel("Customize Sidebar").click({ force: true });
  await page.getByRole("menuitemradio", { name: "Project" }).click();
  const sidebar = page.getByTestId("sidebar");
  await expect(sidebar.getByText("Projects", { exact: true })).toBeVisible();

  const project = sidebar.getByRole("button", { name: "mino", exact: true });
  await project.click();
  await expect(project).toHaveAttribute("aria-expanded", "false");
  await expect(row("s-idle")).toHaveCount(0);
  await expect(group("mino").getByRole("img", { name: "Question" })).toBeVisible();
  await project.click();
  await expect(row("s-idle")).toBeVisible();

  await project.click({ button: "right" });
  await expect(page.getByRole("menuitem", { name: "Copy Path" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);

  await row("s-idle").click();
  await project.hover();
  await sidebar.getByRole("button", { name: "New Session in mino" }).click();
  await expect(page.getByTestId("btn-new-session")).toHaveAttribute("aria-current", "true");
  await expect(page.getByRole("button", { name: "mino", exact: true }).last()).toBeVisible();
});

test("the session menu does not start other sessions", async () => {
  await row("s-idle").click({ button: "right" });
  await expect(page.getByRole("menuitem", { name: "Rename" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: /New Session/ })).toHaveCount(0);
});

test("a suggested session shows its archive button without hovering, and a new message withdraws it", async () => {
  await expect(archiveButton("s-done")).toBeInViewport();
  await expect(archiveButton("s-idle")).toHaveCount(0);
  await row("s-done").click();
  await expect(offer()).toBeVisible();
  await composer().fill("One more thing");
  await page.getByTestId("btn-send").click();
  await expect(offer()).toHaveCount(0);
});

test("the offer under the last reply archives the session", async () => {
  await row("s-done").click();
  await offer().click();
  await expect(row("s-done")).toHaveCount(0);
  await expect(offer()).toHaveCount(0);
});
