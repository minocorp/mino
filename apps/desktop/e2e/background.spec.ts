import { expect, type Page, test } from "@playwright/test";

import { type LaunchedApp, launchMockApp } from "./support/app";

let launched: LaunchedApp;
let page: Page;

test.beforeEach(async () => {
  launched = await launchMockApp();
  page = launched.page;
});

test.afterEach(() => launched.close());

test("work left running is listed, shown, and stopped one by one", async () => {
  await page.getByTestId("session-row-s-running").click();
  await page.getByTestId("background-tasks").click();
  await page.getByTestId("background-task-b-dev").getByRole("button", { name: "bun run dev" }).click();
  await expect(page.getByTestId("task-output")).toContainText("179 passed");

  await page.getByTestId("task-output").getByTestId("stop-task-b-dev").click();
  await expect(page.getByTestId("background-tasks")).toBeHidden();
  await expect(page.getByTestId("background-task-b-watch")).toBeVisible();
});

test("a session at rest shows what still runs, what woke it, and how full it is", async () => {
  const row = page.getByTestId("session-row-s-idle");
  await expect(row.locator("..").getByRole("img", { name: "Running in background" })).toBeVisible();
  await row.click();
  await expect(page.getByTestId("woken-by")).toHaveText("Warm the grammar cache finished");
  await expect(page.getByTestId("limit-notice")).toContainText("Weekly limit 93% used");
  await page.getByTestId("btn-usage").click();
  await expect(page.getByTestId("usage-details")).toContainText("251K of 272K tokens");
});
