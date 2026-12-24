import { expect, type Page, test } from "@playwright/test";

import { type LaunchedApp, launchMockApp } from "./support/app";

let launched: LaunchedApp;
let page: Page;

test.beforeEach(async () => {
  launched = await launchMockApp();
  page = launched.page;
  await resizeWindow(1280, 840);
  await page.getByTestId("session-row-s-running").click();
  await page.getByTestId("btn-open-panel").click();
});

test.afterEach(() => launched.close());

const sidebar = () => page.getByTestId("sidebar");
const composer = () => page.getByTestId("composer-editor");
const panel = () => page.getByTestId("side-panel");

function resizeWindow(width: number, height: number): Promise<void> {
  return launched.app.evaluate(
    ({ BrowserWindow }, [width, height]) => BrowserWindow.getAllWindows()[0].setSize(width, height),
    [width, height],
  );
}

async function pick(label: "Zoom In" | "Zoom Out" | "Actual Size", times = 1): Promise<void> {
  for (let count = 0; count < times; count++) {
    await launched.app.evaluate(({ Menu }, label) => {
      const view = Menu.getApplicationMenu()?.items.find((item) => item.label === "View");
      view?.submenu?.items.find((item) => item.label === label)?.click();
    }, label);
  }
  const wanted = await zoomFactor();
  await page.waitForFunction((wanted) => Math.abs((window.mino?.zoomFactor() ?? 0) - wanted) < 0.001, wanted);
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
}

const zoomFactor = () =>
  launched.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getZoomFactor());

async function expectShown(shown: { sidebar: boolean; chat: boolean; panel: boolean }): Promise<void> {
  await expect(sidebar()).toHaveCount(shown.sidebar ? 1 : 0);
  await expect(composer()).toHaveCount(shown.chat ? 1 : 0);
  await expect(panel()).toHaveCount(shown.panel ? 1 : 0);
}

test("the view menu zooms in steps between 80% and 200%", async () => {
  await pick("Zoom In", 2);
  await expect.poll(zoomFactor).toBeCloseTo(1.25);
  await pick("Zoom In", 9);
  await expect.poll(zoomFactor).toBeCloseTo(2);
  await pick("Zoom Out", 12);
  await expect.poll(zoomFactor).toBeCloseTo(0.8);
  await pick("Actual Size");
  await expect.poll(zoomFactor).toBe(1);
});

test("the window buttons stay in the middle of the top bar", async () => {
  test.skip(process.platform !== "darwin", "only macOS draws its buttons over the page");
  for (const times of [0, 3, 2]) {
    await pick("Zoom In", times);
    const factor = await zoomFactor();
    const bar = await page.getByTestId("top-bar").evaluate((element) => element.getBoundingClientRect().height);
    const y = await launched.app.evaluate(
      ({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getWindowButtonPosition()?.y ?? 0,
    );
    expect(Math.abs(y + 6 - (bar * factor) / 2)).toBeLessThanOrEqual(1);
  }
});

test("the sidebar gives way first and comes back", async () => {
  await expectShown({ sidebar: true, chat: true, panel: true });
  await pick("Zoom In", 3);
  await expectShown({ sidebar: false, chat: true, panel: true });
  const chat = await page.locator("main section").evaluate((element) => element.clientWidth);
  expect(chat).toBeGreaterThanOrEqual(380);

  await page.keyboard.press("ControlOrMeta+b");
  await expect(sidebar()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sidebar()).toHaveCount(0);

  await page.getByTestId("btn-close-panel").click();
  await expectShown({ sidebar: true, chat: true, panel: false });
});

test("the narrowest layout keeps the pane in use and switches between the two", async () => {
  await composer().click();
  await page.keyboard.type("half a thought");
  await pick("Zoom In", 5);
  await expectShown({ sidebar: false, chat: true, panel: false });
  await expect(composer()).toHaveText("half a thought");

  await page.keyboard.press("ControlOrMeta+j");
  await expectShown({ sidebar: false, chat: false, panel: true });
  await page.keyboard.press("ControlOrMeta+j");
  await expectShown({ sidebar: false, chat: true, panel: false });
  await page.getByRole("button", { name: "Review", exact: true }).first().click();
  await expectShown({ sidebar: false, chat: false, panel: true });
  await page.getByTestId("tab-chat").click();
  await page.getByRole("button", { name: "Review", exact: true }).first().click();
  await expectShown({ sidebar: false, chat: false, panel: true });

  await pick("Actual Size");
  await expectShown({ sidebar: true, chat: true, panel: true });
  await expect(composer()).toHaveText("half a thought");
  await panel().click({ position: { x: 200, y: 500 } });
  await pick("Zoom In", 5);
  await expectShown({ sidebar: false, chat: false, panel: true });
});

test("a session picked in the floating sidebar shows its chat", async () => {
  await pick("Zoom In", 5);
  await page.keyboard.press("ControlOrMeta+j");
  await page.keyboard.press("ControlOrMeta+b");
  await page.getByTestId("session-row-s-running").click();
  await expectShown({ sidebar: false, chat: true, panel: false });
});

test("renaming opens the sidebar when it has no room", async () => {
  await pick("Zoom In", 3);
  await page.getByLabel("Session menu").click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  await expect(page.getByLabel("Session name")).toBeFocused();
  await page.keyboard.type("Renamed");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("top-bar")).toContainText("Renamed");
});

test("the native preview covers its pane at every zoom and hides under the sidebar", async () => {
  await page.getByTestId("btn-add-panel-tab").click();
  await page.getByTestId("menu-add-preview").click();
  const nativeBounds = () =>
    launched.app.evaluate(({ BrowserWindow, WebContentsView }) => {
      const views = BrowserWindow.getAllWindows()[0].contentView.children;
      const preview = views.find(
        (view) => view instanceof WebContentsView && !view.webContents.getURL().startsWith("file:"),
      );
      return preview?.getBounds() ?? null;
    });
  const paneBounds = async () => {
    const factor = await zoomFactor();
    return page.locator('[data-testid^="preview-pane-"] > div').evaluate((element, factor) => {
      const { left, top, right, bottom } = element.getBoundingClientRect();
      const [x, y] = [Math.round(left * factor), Math.round(top * factor)];
      return { x, y, width: Math.round(right * factor) - x, height: Math.round(bottom * factor) - y };
    }, factor);
  };
  for (const label of ["Actual Size", "Zoom In", "Zoom In", "Zoom In"] as const) {
    await pick(label);
    await expect(async () => expect(await nativeBounds()).toEqual(await paneBounds())).toPass({ timeout: 5000 });
  }
  await page.keyboard.press("ControlOrMeta+b");
  await expect.poll(nativeBounds).toBeNull();
  await page.keyboard.press("Escape");
  await expect.poll(nativeBounds).not.toBeNull();
});

test("code rows leave no gaps at any zoom", async () => {
  const largestGap = () =>
    panel().evaluate((element) => {
      const rows = [...element.querySelectorAll("[data-index]")].map((row) => row.getBoundingClientRect());
      return Math.max(...rows.slice(1).map((row, index) => Math.abs(row.top - rows[index].bottom)));
    });
  await pick("Zoom Out", 2);
  for (let step = 0; step < 6; step++) {
    await expect.poll(largestGap).toBeLessThan(0.05);
    await pick("Zoom In");
  }
});

test("dialogs fit the smallest window at the largest zoom", async () => {
  await resizeWindow(760, 520);
  await pick("Zoom In", 5);
  for (const key of ["ControlOrMeta+,", "ControlOrMeta+k"]) {
    await page.keyboard.press(key);
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const fits = () =>
      dialog.evaluate((element) => {
        const { top, bottom, left, right } = element.getBoundingClientRect();
        return top >= 0 && left >= 0 && bottom <= window.innerHeight && right <= window.innerWidth;
      });
    await expect.poll(fits).toBe(true);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  }
});
