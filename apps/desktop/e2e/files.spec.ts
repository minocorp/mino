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

const panel = () => page.getByTestId("files-panel");
const viewer = () => page.getByTestId("file-viewer");
const filter = () => page.getByTestId("files-filter");
const conversation = () => page.getByTestId("conversation-scroll");

test("browses folders, opens a file, and comes back to the same place", async () => {
  await page.getByTestId("btn-open-panel").click();
  await page.getByTestId("btn-add-panel-tab").click();
  await page.getByTestId("menu-add-files").click();
  await panel().getByRole("treeitem", { name: "packages" }).click();
  await panel().getByRole("treeitem", { name: "client" }).click();
  await panel().getByRole("treeitem", { name: "src" }).click();
  await panel().getByRole("treeitem", { name: "inbox.ts" }).click();
  await expect(viewer()).toContainText("export const inbox = [];");
  await page.getByTestId("btn-leave-file").click();
  await expect(panel().getByRole("treeitem", { name: "inbox.ts" })).toBeVisible();
});

test("finds a file from the keyboard", async () => {
  await page.keyboard.press("ControlOrMeta+p");
  await expect(filter()).toBeFocused();
  await page.keyboard.type("index.ts");
  await expect(panel().getByRole("option")).toHaveCount(2);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(viewer()).toContainText('export * from "./inbox";');
  await page.keyboard.press("ControlOrMeta+p");
  await expect(filter()).toBeFocused();
  await expect(filter()).toHaveValue("");
});

test("opens files named in the conversation", async () => {
  await conversation().getByRole("link", { name: "crates/mino/src/daemon/connection.rs" }).click();
  await expect(viewer()).toContainText("const LINE_1: usize = 1;");
  await conversation().getByText("connection.rs:120", { exact: true }).click();
  await expect(viewer().getByText("const LINE_120: usize = 120;")).toBeInViewport();
});

test("sends a comment on a line of a file", async () => {
  await conversation().getByRole("link", { name: "crates/mino/src/daemon/connection.rs" }).click();
  await viewer().getByTestId("comment-line-3").click({ force: true });
  await viewer().getByLabel("Review comment").fill("Name this better");
  await page.keyboard.press("Enter");
  await panel().getByTestId("send-review-packet").click();
  await expect(conversation()).toContainText("connection.rs:3");
  await expect(conversation()).toContainText("Name this better");
});

test("keeps each session's files apart", async () => {
  await page.keyboard.press("ControlOrMeta+p");
  await page.keyboard.type("inbox");
  await page.keyboard.press("Enter");
  await expect(viewer()).toBeVisible();
  await page.getByTestId("session-row-s-idle").click();
  await expect(viewer()).toBeHidden();
  await page.getByTestId("session-row-s-running").click();
  await expect(viewer()).toContainText("export const inbox = [];");
});
