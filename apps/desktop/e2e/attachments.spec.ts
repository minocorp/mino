import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { expect, type Page, test } from "@playwright/test";

import { type LaunchedApp, launchApp, launchMockApp, scratchFolder } from "./support/app";
import { type Daemon, startDaemon } from "./support/daemon";

const PIXEL =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";

let daemon: Daemon | undefined;
let launched: LaunchedApp;
let page: Page;

test.afterEach(async () => {
  await launched.close();
  daemon?.stop();
  daemon = undefined;
});

const composer = () => page.getByTestId("composer-editor");
const attachments = () => page.getByTestId("attachment");
const removeButton = (name: string) => page.getByRole("button", { name: `Remove ${name}` });

async function dispatchFiles(kind: "paste" | "drop", names: string[], html = ""): Promise<void> {
  await composer().evaluate(
    (editor, { kind, names, html, pixel }) => {
      const data = new DataTransfer();
      const bytes = Uint8Array.from(atob(pixel), (character) => character.charCodeAt(0));
      for (const name of names) data.items.add(new File([bytes], name, { type: "image/png" }));
      if (html) data.setData("text/html", html);
      const init = { bubbles: true, cancelable: true };
      if (kind === "paste") {
        editor.dispatchEvent(new ClipboardEvent("paste", { ...init, clipboardData: data }));
        return;
      }
      for (const type of ["dragenter", "dragover", "drop"]) {
        editor.dispatchEvent(new DragEvent(type, { ...init, dataTransfer: data }));
      }
    },
    { kind, names, html, pixel: PIXEL },
  );
}

async function openWithDaemon(): Promise<void> {
  daemon = await startDaemon();
  launched = await launchApp(daemon.env);
  page = launched.page;
  await expect
    .poll(() => page.evaluate(async () => (await window.mino?.snapshotHosts())?.[0]?.state))
    .toBe("connected");
}

test.describe("in the composer", () => {
  test.beforeEach(async () => {
    launched = await launchMockApp();
    page = launched.page;
    await page.getByTestId("session-row-s-idle").click();
  });

  test("an image dropped on the text is attached once", async () => {
    await dispatchFiles("drop", ["cat.png"], '<img src="https://example.com/cat.png">');
    await expect(removeButton("cat.png")).toHaveCount(1);
    await expect(attachments()).toHaveCount(1);
    await expect(composer()).toHaveText("");
  });

  test("pasted images can be told apart", async () => {
    await dispatchFiles("paste", ["image.png", "image.png"]);
    await expect(removeButton("Pasted image 1.png")).toHaveCount(1);
    await expect(removeButton("Pasted image 2.png")).toHaveCount(1);
  });

  test("an attached image opens in full and closes with Escape", async () => {
    await dispatchFiles("paste", ["shot.png"]);
    await page.getByRole("button", { name: "View shot.png" }).click();
    await expect(page.getByTestId("image-viewer")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("image-viewer")).toBeHidden();
  });

  test("files are not taken while a question is open", async () => {
    await page.getByTestId("session-row-s-question").click();
    await expect(page.getByTestId("question-dock")).toBeVisible();
    await dispatchFiles("drop", ["cat.png"]);
    await expect(attachments()).toHaveCount(0);
  });
});

test("attached images are still there after the window reloads", async () => {
  await openWithDaemon();
  await dispatchFiles("paste", ["shot.png"]);
  await expect(page.getByTestId("btn-send")).toBeEnabled();
  await page.reload();
  await expect(removeButton("shot.png")).toHaveCount(1);
  await expect(attachments().locator("img")).toHaveAttribute("src", /^data:image\/png/);
  await removeButton("shot.png").click({ force: true });
  await page.reload();
  await page.getByTestId("composer-editor").waitFor();
  await expect(attachments()).toHaveCount(0);
});

test("an iPhone photo becomes an image that agents can read", async () => {
  test.skip(process.platform !== "darwin", "only macOS can read HEIC");
  await openWithDaemon();
  const folder = scratchFolder("photo");
  const source = path.join(folder, "source.png");
  const photo = path.join(folder, "IMG_0001.HEIC");
  writeFileSync(source, Buffer.from(PIXEL, "base64"));
  execFileSync("sips", ["-z", "300", "400", source], { stdio: "ignore" });
  execFileSync("sips", ["-s", "format", "heic", source, "--out", photo], { stdio: "ignore" });
  await page.locator("input[type=file]").setInputFiles(photo);
  await expect(removeButton("IMG_0001.jpg")).toHaveCount(1);
  const image = attachments().locator("img");
  await expect(image).toBeVisible();
  expect(await image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
});
