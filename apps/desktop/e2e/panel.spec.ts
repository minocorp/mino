import { expect, type Page, test } from "@playwright/test";

import { type LaunchedApp, launchMockApp } from "./support/app";

const INITIAL_WIDTH = 420;

let launched: LaunchedApp;
let page: Page;

test.beforeEach(async () => {
  launched = await launchMockApp();
  page = launched.page;
  await page.getByTestId("session-row-s-running").click();
  await page.getByTestId("btn-open-panel").click();
});

test.afterEach(() => launched.close());

const panel = () => page.getByTestId("side-panel");
const handle = () => page.getByRole("separator", { name: "Resize panel" });
const widthOf = async () => (await panel().boundingBox())?.width ?? 0;

async function dragHandle(distance: number): Promise<void> {
  const box = await handle().boundingBox();
  if (!box) throw new Error("The panel cannot be resized");
  await page.mouse.move(box.x, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(box.x + distance, box.y + 200, { steps: 12 });
  await page.mouse.up();
}

test("the panel follows the pointer while it is resized", async () => {
  const before = await widthOf();
  await dragHandle(60);
  await expect.poll(widthOf).toBe(before - 60);
  await page.mouse.move(300, 300);
  expect(await widthOf()).toBe(before - 60);
});

test("the panel can be resized from the keyboard", async () => {
  const before = await widthOf();
  await handle().focus();
  await page.keyboard.press("ArrowRight");
  await expect.poll(widthOf).toBe(before - 16);
  await page.keyboard.press("Enter");
  await expect.poll(widthOf).toBe(INITIAL_WIDTH);
});

test("a menu over the panel hides the native preview", async () => {
  const nativeViews = () =>
    launched.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].contentView.children.length);
  const withoutPreview = await nativeViews();
  await page.getByTestId("btn-add-panel-tab").click();
  await page.getByTestId("menu-add-preview").click();
  await expect.poll(nativeViews).toBe(withoutPreview + 1);
  await page.getByTestId("btn-add-panel-tab").click();
  await expect.poll(nativeViews).toBe(withoutPreview);
  await page.keyboard.press("Escape");
  await expect.poll(nativeViews).toBe(withoutPreview + 1);
});
