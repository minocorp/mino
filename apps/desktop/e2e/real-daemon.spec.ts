import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, type Page, test } from "@playwright/test";

import { type LaunchedApp, launchApp, scratchFolder } from "./support/app";
import {
  BARE_SHELL,
  createRepository,
  type Daemon,
  daemonPid,
  exposeDaemon,
  fakeTailscale,
  SHELL,
  startDaemon,
} from "./support/daemon";

const TAILNET_PORT = 6466;
const UNASSIGNED_ADDRESS = "192.0.2.1";
const RED_PIXEL =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";

let daemon: Daemon;
let launched: LaunchedApp;
let page: Page;
let repository: string;

test.beforeEach(async () => {
  daemon = await startDaemon();
  repository = createRepository("shop");
  launched = await launchApp(daemon.env);
  page = launched.page;
  await expect
    .poll(() => page.evaluate(async () => (await window.mino?.snapshotHosts())?.[0]?.state))
    .toBe("connected");
  await page.evaluate((folder) => window.mino?.rpc("local", "projects/add", { path: folder }), repository);
});

test.afterEach(async () => {
  await launched?.close();
  daemon?.stop();
});

const composer = () => page.getByTestId("composer-editor");
const conversation = () => page.getByTestId("conversation-scroll");

async function write(text: string): Promise<void> {
  await composer().click();
  await page.keyboard.insertText(text);
}

async function startSession(text: string): Promise<void> {
  await page.getByTestId("btn-new-session").click();
  await page.getByRole("button", { name: "No project" }).click();
  await page.getByRole("menuitemradio", { name: "shop" }).click();
  await expect(page.getByTestId("btn-model-selector")).toContainText("Opus");
  await write(text);
  await page.keyboard.press("Enter");
}

test("shows the running daemon in Settings", async () => {
  await page.getByTestId("btn-settings").click();
  await expect(page.getByTestId("settings-modal")).toContainText(/Running · PID \d+/);
});

test("a name given by double-clicking reaches the daemon", async () => {
  await startSession("write 1 files");
  await expect(conversation()).toContainText("Done: write 1 files");
  await page.locator("[data-testid^=session-row-]").dblclick();
  await page.keyboard.type("Shop cleanup");
  await page.keyboard.press("Enter");
  await expect
    .poll(() => page.evaluate(async () => (await window.mino?.snapshotHosts())?.[0]?.sessions[0]?.title))
    .toBe("Shop cleanup");
  await page.reload();
  await expect(page.locator("[data-testid^=session-row-]")).toContainText("Shop cleanup");
});

test("reviews real changes from a session", async () => {
  await startSession("write 3 files");
  await expect(conversation()).toContainText("Done: write 3 files");
  await expect(conversation()).toContainText("3 files changed");
  await conversation().getByRole("button", { name: "Review" }).click();
  await expect(page.getByTestId("review-panel")).toContainText("file-1.ts");
  await expect(page.getByTestId("review-panel")).toContainText("value_1_0");
});

test("opens the line a reply points at and follows edits to the file", async () => {
  await startSession("write 3 files");
  await expect(conversation()).toContainText("3 files changed");
  await write("see [the value](file-2.ts:30)");
  await page.keyboard.press("Enter");
  await conversation().locator("a[data-file]").last().click();
  const viewer = page.getByTestId("file-viewer");
  await expect(viewer.getByText("export const value_2_29 = 29;")).toBeInViewport();

  appendFileSync(path.join(repository, "src", "file-2.ts"), "// mine\n");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await viewer.getByText("export const value_2_29 = 29;").hover();
  await page.mouse.wheel(0, 2000);
  await expect(viewer).toContainText("// mine");
});

test("says why a file outside the project is not shown", async () => {
  await startSession("see [the hosts](/etc/hosts)");
  await conversation().locator("a[data-file]").last().click();
  await expect(page.getByTestId("file-viewer")).toContainText("This file is outside the project");
});

test("shows the agent's images and says why one cannot be shown", async () => {
  const file = path.join(repository, "home.png");
  writeFileSync(file, Buffer.from(RED_PIXEL, "base64"));
  await startSession(`show ${file}`);
  const image = conversation().getByTestId("shown-image");
  await expect(image.locator("img")).toHaveAttribute("src", /^data:image\/png/);
  await expect(image).toContainText("home");
  await image.getByRole("button", { name: "View home" }).click();
  await expect(page.getByTestId("image-viewer")).toBeVisible();
  await page.keyboard.press("Escape");

  await write("show missing.png");
  await page.keyboard.press("Enter");
  await expect(conversation()).toContainText("missing.png: No such file");
});

test("archiving frees the worktree and unarchiving brings it back", async () => {
  const worktree = path.join(daemon.home, "worktrees", "shop", "tidy-up");
  await page.evaluate(async () => {
    const [project] = (await window.mino?.snapshotHosts())?.[0]?.projects ?? [];
    const choice = { agent: "claude", model: "opus" } as const;
    const checkout = { kind: "worktree" } as const;
    await window.mino?.rpc("local", "sessions/start", { project: project.id, checkout, ...choice, text: "Tidy up" });
  });
  const row = page.locator("[data-testid^=session-row-]");
  await row.click();
  await expect(conversation()).toContainText("Done: Tidy up");
  expect(existsSync(worktree)).toBe(true);
  const setArchived = (archived: boolean) =>
    page.evaluate(async (archived) => {
      const [session] = (await window.mino?.snapshotHosts())?.[0]?.sessions ?? [];
      await window.mino?.rpc("local", "sessions/archive", { id: session.id, archived });
    }, archived);
  await setArchived(true);
  expect(existsSync(worktree)).toBe(false);
  await setArchived(false);
  expect(existsSync(path.join(worktree, ".git"))).toBe(true);
});

test("answers a question and continues", async () => {
  await startSession("ask");
  await page.getByTestId("question-dock").getByText("SQLite").click();
  await expect(conversation()).toContainText("Using SQLite.");
  await expect(page.getByTestId("question-dock")).toBeHidden();
});

async function recordNotifications(isFocused: boolean): Promise<() => Promise<string[]>> {
  await launched.app.evaluate(({ BrowserWindow, Notification }, isFocused) => {
    const shown: string[] = [];
    Object.assign(globalThis, { shown });
    const [win = null] = BrowserWindow.getAllWindows();
    BrowserWindow.getFocusedWindow = () => (isFocused ? win : null);
    Notification.prototype.show = function show() {
      shown.push(this.body);
    };
  }, isFocused);
  return () => launched.app.evaluate(() => (globalThis as unknown as { shown: string[] }).shown);
}

test("a notification carries the question itself", async () => {
  const shown = await recordNotifications(false);
  await startSession("ask");
  const question = page.getByTestId("question-dock");
  await expect.poll(shown).toHaveLength(1);
  await expect(question).toContainText((await shown())[0] ?? "no notification");
});

test("nothing pops up for a session that is already in sight", async () => {
  const shown = await recordNotifications(true);
  await startSession("ask");
  await expect(page.getByTestId("question-dock")).toBeVisible();
  expect(await shown()).toEqual([]);
});

test("keeps working while agents run and shows what they reported", async () => {
  await startSession("delegate 2500");
  const agents = conversation().getByRole("button", { name: /^Agent/ });
  await expect(agents).toHaveCount(2);
  await expect(conversation()).toContainText("Launched both.");
  await expect(agents.first()).toContainText("Running check Audit prices");
  await expect(page.getByTestId("btn-send")).toHaveAccessibleName("Stop");
  await agents.first().click();
  const inside = page.getByTestId("subagent-scroll");
  await expect(inside).toContainText("Audit prices and report back.");
  await expect(inside).toContainText("check Audit prices");
  await expect(conversation()).toContainText("Both agents are back.");
  await expect(inside).toContainText("Report of");
  await expect(page.getByTestId("btn-send")).not.toHaveAccessibleName("Stop");
});

test("stopping the session stops its agents", async () => {
  await startSession("delegate");
  const agents = conversation().getByRole("button", { name: /^Agent/ });
  await expect(conversation()).toContainText("Launched both.");
  await agents.first().click();
  await page.getByTestId("btn-send").click();
  await expect(page.getByTestId("btn-send")).not.toHaveAccessibleName("Stop");
  await expect(page.getByTestId("subagent-scroll")).toContainText("Stopped");
});

test("gives back an unread message with its attachment when stopped", async () => {
  await startSession("wait");
  await expect(page.getByTestId("btn-send")).toHaveAccessibleName("Stop");
  const file = path.join(scratchFolder("files"), "notes.txt");
  writeFileSync(file, "hello");
  await write("read this next");
  await page.locator("input[type=file]").setInputFiles(file);
  await expect(page.getByTestId("btn-queue-send")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(composer()).toHaveText("");
  await page.getByTestId("btn-send").click();
  await expect(composer()).toHaveText("read this next");
  await expect(page.getByTitle("notes.txt")).toBeVisible();
});

test("follows a long reply to its end and keeps it virtualized", async () => {
  await startSession("long 150");
  const end = conversation().getByText("Section 150");
  await expect(end).toBeInViewport();
  expect(await page.getByTestId("virtual-row").count()).toBeLessThan(80);

  await write("one");
  for (let line = 0; line < 6; line++) await page.keyboard.press("Shift+Enter");
  await expect(end).toBeInViewport();
  await expect(page.getByRole("button", { name: "Scroll to end" })).toBeHidden();

  await conversation().hover();
  await page.mouse.wheel(0, -1200);
  await expect(page.getByRole("button", { name: "Scroll to end" })).toBeVisible();
});

test("marks a session read when it finishes on screen, unless marked unread by hand", async () => {
  await startSession("run");
  await expect(conversation()).toContainText("Done: run");
  const unread = page.getByTestId("sidebar").getByRole("img", { name: "Unread" });
  await expect(unread).toBeHidden();
  await page.getByRole("button", { name: "Session menu" }).click();
  await page.getByRole("menuitem", { name: "Mark as Unread" }).click();
  await expect(unread).toBeVisible();
});

test("runs what is typed in a terminal", async () => {
  await startSession("run");
  await expect(conversation()).toContainText("Done: run");
  await page.getByTestId("btn-open-panel").click();
  await page.getByTestId("btn-add-panel-tab").click();
  await page.getByTestId("menu-add-terminal").click();
  await page.getByRole("textbox", { name: "Terminal input" }).focus();
  await page.keyboard.type("touch 한글.txt");
  await page.keyboard.press("Enter");
  await expect.poll(() => existsSync(path.join(repository, "한글.txt"))).toBe(true);
});

test("leaves a session when it is deleted", async () => {
  await startSession("run");
  await expect(conversation()).toContainText("Done: run");
  await page.getByRole("button", { name: "Session menu" }).click();
  await page.getByRole("menuitem", { name: "Delete…" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByTestId("btn-new-session")).toHaveAttribute("aria-current", "true");
});

test("opens a link from a reply outside the app", async () => {
  await launched.app.evaluate(({ shell }) => {
    shell.openExternal = async (url) => void Object.assign(globalThis, { openedUrl: url });
  });
  const address = page.url();
  await startSession("see [the docs](https://example.com/docs)");
  await conversation().getByRole("link", { name: "the docs" }).last().click({ noWaitAfter: true });
  await expect
    .poll(() => launched.app.evaluate(() => (globalThis as { openedUrl?: string }).openedUrl))
    .toBe("https://example.com/docs");
  expect(page.url()).toBe(address);
});

test("keeps streaming a session after another subscription to it closes", async () => {
  await startSession("run");
  await expect(conversation()).toContainText("Done: run");
  await page.evaluate(async () => {
    const [host] = (await window.mino?.snapshotHosts()) ?? [];
    const closeOther = await window.mino?.subscribeSession(host.id, host.sessions[0].id, () => {});
    await closeOther?.();
  });
  await write("again");
  await page.keyboard.press("Enter");
  await expect(conversation()).toContainText("Done: again");
});

test("keeps streaming the open session after the daemon restarts", async () => {
  await startSession("run");
  await expect(conversation()).toContainText("Done: run");
  try {
    await page.evaluate(() => window.mino?.restartLocalDaemon());
    await expect(composer()).toBeVisible();
    await write("again");
    await page.keyboard.press("Enter");
    await expect(conversation()).toContainText("Done: again");
  } finally {
    await page.evaluate(() => window.mino?.rpc("local", "daemon/stop", null));
  }
});

test("adds a project from a folder on another computer", async () => {
  const remote = await startDaemon();
  const close = await exposeDaemon(remote, TAILNET_PORT);
  const settings = page.getByTestId("settings-modal");
  try {
    await page.getByTestId("btn-settings").click();
    await settings.getByLabel("Tailscale name or IP").fill("127.0.0.1");
    await settings.getByRole("button", { name: "Add", exact: true }).click();
    await expect(settings).toContainText("127.0.0.1Connected");
    await settings.getByRole("button", { name: "Close" }).click();

    await page.getByTestId("sidebar").getByRole("button", { name: "Add Project" }).click();
    const dialog = page.getByTestId("add-project-modal");
    await dialog.getByRole("button", { name: "127.0.0.1" }).click();
    await dialog.getByLabel("Filter or enter a path").fill(path.dirname(repository));
    await page.keyboard.press("Enter");
    await dialog.getByRole("button", { name: "shop" }).first().click();
    await dialog.getByRole("button", { name: "Add shop" }).click();
    await expect(dialog).toBeHidden();

    close();
    remote.stop();
    await page.getByTestId("btn-settings").click();
    await expect(settings).toContainText("127.0.0.1Offline");
  } finally {
    close();
    remote.stop();
  }
});

test("undoing everything keeps a file that was edited after the agent", async () => {
  await startSession("write 3 files");
  await expect(conversation()).toContainText("3 files changed");
  const edited = path.join(repository, "src", "file-1.ts");
  appendFileSync(edited, "// mine\n");

  await conversation().getByText("write 3 files", { exact: true }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Undo Everything…" }).click();
  const dialog = page.getByTestId("confirm-dialog");
  await expect(dialog).toContainText("2 files put back");
  await expect(dialog).toContainText("1 file kept, edited after the agent");
  await dialog.getByRole("button", { name: "Undo", exact: true }).click();

  await expect.poll(() => existsSync(path.join(repository, "src", "file-2.ts"))).toBe(false);
  expect(readFileSync(edited, "utf8")).toContain("// mine");
  await expect(composer()).toHaveText("write 3 files");
});

test("shows a sent image in the conversation", async () => {
  const image = path.join(scratchFolder("files"), "shot.png");
  writeFileSync(image, Buffer.from(RED_PIXEL, "base64"));
  await page.locator("input[type=file]").setInputFiles(image);
  await startSession("run");
  const sent = conversation().getByRole("button", { name: "View shot.png" });
  await expect(sent.locator("img")).toBeVisible();
  await sent.click();
  await expect(page.getByTestId("image-viewer").getByRole("img", { name: "shot.png" })).toBeVisible();
});

test("starts the daemon again when it dies", async () => {
  await startSession("run");
  await expect(conversation()).toContainText("Done: run");
  const dead = daemonPid(daemon.home);
  process.kill(dead, "SIGKILL");
  await expect.poll(() => daemonPid(daemon.home), { timeout: 20_000 }).not.toBe(dead);
  await expect(page.getByTestId("btn-send")).toBeVisible();
  await write("again");
  await page.keyboard.press("Enter");
  await expect(conversation()).toContainText("Done: again");
});

test("says what to install when no agent is found", async () => {
  await launched.close();
  daemon.stop();
  daemon = await startDaemon(BARE_SHELL);
  launched = await launchApp(daemon.env);
  const notice = launched.page.getByTestId("agent-notice");
  await expect(notice).toContainText("claude is not installed on this host");
  await notice.getByRole("button", { name: "Check Again" }).click();
  await expect(launched.page.locator('[data-slot="toast"]')).toContainText("Still not found");
});

test("remote access that cannot serve stays on, says why, and can be turned off", async () => {
  await launched.close();
  daemon.stop();
  const PATH = `${fakeTailscale(UNASSIGNED_ADDRESS)}${path.delimiter}${process.env.PATH}`;
  daemon = await startDaemon(SHELL, { PATH });
  launched = await launchApp(daemon.env);
  await launched.page.getByTestId("btn-settings").click();
  const settings = launched.page.getByTestId("settings-modal");
  const remoteAccess = settings.getByRole("switch", { name: "Remote access" });
  await expect(remoteAccess).toBeEnabled();
  await expect(remoteAccess).not.toBeChecked();

  await remoteAccess.click();
  await expect(remoteAccess).toBeChecked();
  await expect(settings.getByRole("alert")).toContainText(`failed to listen on ${UNASSIGNED_ADDRESS}`);

  await remoteAccess.click();
  await expect(remoteAccess).not.toBeChecked();
  await expect(settings.getByRole("alert")).toBeHidden();
});

test("an empty project is listed, and removing it can be undone", async () => {
  const sidebar = page.getByTestId("sidebar");
  const project = sidebar.getByRole("button", { name: "shop", exact: true });
  await page.getByLabel("Customize Sidebar").click({ force: true });
  await page.getByRole("menuitemradio", { name: "Project" }).click();
  await expect(sidebar).toContainText("No sessions");
  await project.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Remove Project" }).click();
  await expect(project).toHaveCount(0);
  expect(existsSync(repository)).toBe(true);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(project).toBeVisible();
});

test("a project with sessions cannot be removed", async () => {
  await page.getByLabel("Customize Sidebar").click({ force: true });
  await page.getByRole("menuitemradio", { name: "Project" }).click();
  await startSession("write 1 files");
  await expect(conversation()).toContainText("Done: write 1 files");
  await page.getByTestId("sidebar").getByRole("button", { name: "shop", exact: true }).click({ button: "right" });
  await expect(page.getByRole("menuitem", { name: "Remove Project" })).toBeDisabled();
});
