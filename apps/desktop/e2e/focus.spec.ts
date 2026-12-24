import { expect, type Locator, type Page, test } from "@playwright/test";

import { type LaunchedApp, launchMockApp } from "./support/app";

let launched: LaunchedApp;
let page: Page;

test.beforeEach(async () => {
  launched = await launchMockApp();
  page = launched.page;
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test.afterEach(() => launched.close());

const row = () => page.getByTestId("session-row-s-idle");
const nameField = () => page.getByLabel("Session name");

const showsRing = (target: Locator) =>
  target.evaluate((element) => {
    const probe = document.createElement("i");
    probe.style.color = "var(--ring)";
    element.parentElement?.append(probe);
    const ring = getComputedStyle(probe).color;
    probe.remove();
    const parts = [element, element.closest("[data-slot=input-group]")].filter((part) => part !== null);
    return parts.some((part) => {
      const { outlineStyle, borderTopColor, borderTopWidth, boxShadow } = getComputedStyle(part);
      const hasBorder = borderTopWidth !== "0px" && borderTopColor === ring;
      return outlineStyle !== "none" || hasBorder || boxShadow.includes("0px 0px 0px 3px");
    });
  });

const showsFill = (target: Locator) =>
  target.evaluate((element) => getComputedStyle(element).backgroundImage !== "none");

async function renameFromMenu(): Promise<void> {
  await row().click({ button: "right" });
  await page.getByRole("menuitem", { name: "Rename" }).click();
  await expect(nameField()).toBeFocused();
}

test("renaming a session shows no ring on the field or the row", async () => {
  await renameFromMenu();
  expect(await showsRing(nameField())).toBe(false);
  await page.keyboard.type("Renamed");
  await page.keyboard.press("Enter");
  await expect(row()).toBeFocused();
  expect(await showsRing(row())).toBe(false);
});

test("text fields show no ring", async () => {
  await page.keyboard.press("Meta+k");
  const search = page.getByPlaceholder("Search sessions and commands");
  await expect(search).toBeFocused();
  expect(await showsRing(search)).toBe(false);
  await page.keyboard.press("Escape");

  await page.keyboard.press("Meta+,");
  const address = page.getByLabel("Tailscale name or IP");
  await address.focus();
  expect(await showsRing(address)).toBe(false);
});

test("Tab fills the focused button without a ring and the pointer clears it", async () => {
  const focused = page.locator("button:focus");
  await page.getByTestId("composer-editor").click();
  await page.keyboard.press("Tab");
  await expect(focused).toHaveCount(1);
  expect(await showsFill(focused)).toBe(true);
  expect(await showsRing(focused)).toBe(false);
  await page.getByTestId("top-bar").click({ position: { x: 600, y: 4 } });
  await row().focus();
  expect(await showsFill(row())).toBe(false);
});

test("high contrast keeps every ring", async () => {
  await page.emulateMedia({ contrast: "more" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", /-hc$/);
  await renameFromMenu();
  expect(await showsRing(nameField())).toBe(true);
  await page.keyboard.press("Enter");
  await expect(row()).toBeFocused();
  expect(await showsRing(row())).toBe(true);
});
