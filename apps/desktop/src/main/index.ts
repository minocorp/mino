import path from "node:path";
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  powerMonitor,
  type Rectangle,
  screen,
  shell,
  webContents,
} from "electron";

import { buildInbox } from "@mino/client";
import type { MethodMap, MethodName } from "@mino/proto";

import { openInEditor } from "./editors";
import { HostManager } from "./host-manager";
import { downloadImage, imageAsJpeg } from "./images";
import { keepOnApp, openWebLink } from "./links";
import { installAppMenu } from "./menu";
import { DEFAULT_NOTIFICATIONS, type NotificationPreferences } from "./notifications";
import { PreviewManager } from "./preview";
import { SessionNotifications } from "./session-notifications";
import { WindowStreams } from "./streams";
import { openTailscale } from "./tailscale";
import { Updates } from "./updates";
import { loadWindow, saveWindow } from "./window-bounds";
import { WINDOW_BACKGROUND } from "./window-colors";
import { nextZoom, windowButtonPosition, type ZoomStep } from "./zoom";

const CRASH_LOOP_MS = 10_000;
const DEFAULT_SIZE = { width: 1280, height: 840 };

let hostManager: HostManager;
const previewManager = new PreviewManager();
const windows = new Set<BrowserWindow>();
const windowStreams = new Map<number, WindowStreams>();
const views = new Map<number, WindowView>();
const notifications = new SessionNotifications(showSession);
const updates = new Updates((state) => broadcast("mino:update", state));
let notificationPreferences = DEFAULT_NOTIFICATIONS;
let pendingFocus: SessionTarget | null = null;

interface SessionTarget {
  host: string;
  sessionId: string;
}

interface WindowView {
  session: SessionTarget | null;
  isSidebarShown: boolean;
}

function broadcast(channel: string, payload: unknown): void {
  for (const win of windows) {
    if (!win.isDestroyed()) win.webContents.send(channel, payload);
  }
}

function windowFile(): string {
  return path.join(app.getPath("userData"), "window.json");
}

function resetWindowResources(win: BrowserWindow, id = win.id): void {
  views.delete(id);
  windowStreams.get(id)?.closeAll();
  previewManager.closeAllForWindow(win, id);
}

function reloadAfterCrash(win: BrowserWindow): void {
  let crashedAt = 0;
  win.webContents.on("render-process-gone", (_event, { reason }) => {
    if (reason === "clean-exit" || win.isDestroyed()) return;
    console.error(`The window stopped: ${reason}`);
    const isLooping = Date.now() - crashedAt < CRASH_LOOP_MS;
    crashedAt = Date.now();
    if (!isLooping) {
      resetWindowResources(win);
      win.webContents.reload();
    }
  });
}

function defaultSize(): { width: number; height: number } {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  return { width: Math.min(DEFAULT_SIZE.width, width), height: Math.min(DEFAULT_SIZE.height, height) };
}

function alignWindowButtons(win: BrowserWindow): void {
  if (process.platform === "darwin") win.setWindowButtonPosition(windowButtonPosition(win.webContents.getZoomFactor()));
}

function zoom(step: ZoomStep): void {
  const win = BrowserWindow.getFocusedWindow() ?? windows.values().next().value;
  if (!win) return;
  win.webContents.setZoomFactor(nextZoom(win.webContents.getZoomFactor(), step));
  for (const each of windows) alignWindowButtons(each);
}

function createMainWindow(): BrowserWindow {
  const isMac = process.platform === "darwin";
  const saved =
    windows.size === 0
      ? loadWindow(
          windowFile(),
          screen.getAllDisplays().map(({ workArea }) => workArea),
        )
      : null;
  const win = new BrowserWindow({
    ...(saved?.bounds ?? defaultSize()),
    minWidth: 760,
    minHeight: 520,
    show: false,
    backgroundColor: WINDOW_BACKGROUND.dark,
    titleBarStyle: isMac ? "hiddenInset" : "default",
    webPreferences: {
      preload: path.join(__dirname, "../preload/index.cjs"),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const { id } = win;
  windows.add(win);
  windowStreams.set(id, new WindowStreams(win));
  keepOnApp(win);
  reloadAfterCrash(win);
  if (saved?.isMaximized) win.maximize();

  win.once("ready-to-show", () => {
    alignWindowButtons(win);
    win.show();
  });

  win.on("enter-full-screen", () => {
    win.webContents.send("mino:fullscreen", true);
  });
  win.on("leave-full-screen", () => {
    win.webContents.send("mino:fullscreen", false);
  });

  win.on("close", () => {
    saveWindow(windowFile(), { bounds: win.getNormalBounds(), isMaximized: win.isMaximized() });
  });

  win.webContents.on("did-start-navigation", (_e, _url, isInPlace, isMainFrame) => {
    if (isMainFrame && !isInPlace) resetWindowResources(win, id);
  });

  win.on("closed", () => {
    resetWindowResources(win, id);
    windowStreams.delete(id);
    windows.delete(win);
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    void win.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    void win.loadFile(path.join(__dirname, "../renderer/index.html"));
  }
  return win;
}

function streamsOf(event: Electron.IpcMainInvokeEvent): WindowStreams | undefined {
  const win = BrowserWindow.fromWebContents(event.sender);
  return win ? windowStreams.get(win.id) : undefined;
}

function isInSight({ host, sessionId }: SessionTarget): boolean {
  const focused = BrowserWindow.getFocusedWindow();
  const view = focused && views.get(focused.id);
  if (!view) return false;
  return view.isSidebarShown || (view.session?.host === host && view.session.sessionId === sessionId);
}

function showApp(): void {
  const [win] = windows;
  if (!win) {
    createMainWindow();
    return;
  }
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function showSession(target: SessionTarget): void {
  const [win] = windows;
  if (!win) {
    pendingFocus = target;
    createMainWindow();
    return;
  }
  win.show();
  win.focus();
  win.webContents.send("mino:focus-session", target);
}

function registerIpc(): void {
  ipcMain.handle("mino:hosts:snapshot", () => hostManager.snapshot());
  ipcMain.handle("mino:hosts:add", (_e, address: string, name?: string) => hostManager.addRemoteHost(address, name));
  ipcMain.handle("mino:hosts:remove", (_e, hostId: string) => hostManager.removeRemoteHost(hostId));
  ipcMain.handle("mino:daemon:start", () => hostManager.startLocalDaemon());
  ipcMain.handle("mino:daemon:restart", () => hostManager.restartLocalDaemon());
  ipcMain.handle("mino:daemon:restart-idle", () => hostManager.restartIdleDaemon());

  ipcMain.handle(
    "mino:rpc",
    async <M extends MethodName>(
      _e: Electron.IpcMainInvokeEvent,
      hostId: string,
      method: M,
      params: MethodMap[M]["params"],
    ) => hostManager.call(hostId, method, params),
  );

  ipcMain.handle("mino:stream:session", (event, key: string, hostId: string, sessionId: string) =>
    streamsOf(event)?.open(event.sender, key, (post) => hostManager.subscribeSession(hostId, sessionId, post)),
  );
  ipcMain.handle(
    "mino:stream:subagent",
    (event, key: string, hostId: string, target: { session: string; id: string }) =>
      streamsOf(event)?.open(event.sender, key, (post) => hostManager.subscribeSubagent(hostId, target, post)),
  );
  ipcMain.handle("mino:stream:terminal", (event, key: string, hostId: string, terminalId: string) =>
    streamsOf(event)?.open(event.sender, key, (post) =>
      hostManager.subscribeTerminal(hostId, terminalId, (output) =>
        post(
          output.kind === "exited"
            ? { kind: "exited" }
            : { kind: output.kind, bytes: Buffer.from(output.data, "base64") },
        ),
      ),
    ),
  );
  ipcMain.handle("mino:stream:close", (event, key: string) => streamsOf(event)?.close(key));

  ipcMain.handle("mino:dialog:pick-folder", async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const options: Electron.OpenDialogOptions = {
      properties: ["openDirectory", "createDirectory"],
    };
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
    return result.canceled ? null : (result.filePaths[0] ?? null);
  });

  ipcMain.handle("mino:shell:open-external", (_e, target: string) => openWebLink(target));
  ipcMain.handle("mino:shell:open-log", () => shell.openPath(hostManager.paths.logFile));
  ipcMain.handle("mino:shell:open-editor", (_e, editor: string, target: string) => openInEditor(editor, target));

  ipcMain.handle("mino:tailscale:open", () => openTailscale());
  ipcMain.handle("mino:image:jpeg", (_e, file: string) => imageAsJpeg(file));
  ipcMain.handle("mino:image:download", (_e, url: string) => downloadImage(url));

  ipcMain.handle("mino:notifications:set", (_e, preferences: NotificationPreferences) => {
    notificationPreferences = preferences;
  });
  ipcMain.on("mino:focus-session:ready", (event) => {
    if (!pendingFocus) return;
    event.sender.send("mino:focus-session", pendingFocus);
    pendingFocus = null;
  });

  ipcMain.handle("mino:window:viewing", (event, view: WindowView) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win) views.set(win.id, view);
  });

  ipcMain.handle("mino:update:snapshot", () => updates.snapshot());
  ipcMain.handle("mino:update:check", () => updates.check());
  ipcMain.handle("mino:update:install", () => updates.install());

  ipcMain.handle("mino:window:new", () => {
    createMainWindow();
  });

  ipcMain.handle("mino:window:set-theme-bg", (event, mode: "dark" | "light") => {
    const win = BrowserWindow.fromWebContents(event.sender);
    win?.setBackgroundColor(WINDOW_BACKGROUND[mode]);
  });

  ipcMain.handle("mino:preview:open", (event, tabId: string, url: string, bounds: Rectangle) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win) previewManager.open(win, tabId, url, bounds);
  });
  ipcMain.handle("mino:preview:navigate", (event, tabId: string, url: string) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win) previewManager.navigate(win.id, tabId, url);
  });
  ipcMain.handle("mino:preview:reload", (event, tabId: string) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win) previewManager.reload(win.id, tabId);
  });
  ipcMain.handle("mino:preview:bounds", (event, tabId: string, bounds: Rectangle) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win) previewManager.setBounds(win.id, tabId, bounds);
  });
  ipcMain.handle("mino:preview:hide", (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win) previewManager.hideAllForWindow(win);
  });
  ipcMain.handle("mino:preview:close", (event, tabId: string) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win) previewManager.close(win, tabId, win.id);
  });
  ipcMain.handle("mino:preview:screenshot", (event, tabId: string) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    return win ? previewManager.captureScreenshot(win.id, tabId) : null;
  });
  ipcMain.handle("mino:preview:devtools", (event, tabId: string) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win) previewManager.toggleDevTools(win.id, tabId);
  });

  ipcMain.handle("mino:diagnostics", () => ({
    version: app.getVersion(),
    webContentsCount: webContents.getAllWebContents().length,
    previewCount: previewManager.activeCount(),
    rssBytes: process.memoryUsage().rss,
    isMock: process.env.MINO_MOCK === "1",
  }));
}

async function start(): Promise<void> {
  await app.whenReady();
  hostManager = new HostManager(app.getPath("userData"), { version: app.getVersion(), isPackaged: app.isPackaged });
  registerIpc();

  installAppMenu(createMainWindow, (win, command) => {
    const target = win ?? BrowserWindow.getFocusedWindow() ?? [...windows][0];
    target?.webContents.send("mino:command", command);
  }, zoom);

  hostManager.onHosts((hosts) => {
    broadcast("mino:hosts", hosts);
    notifications.dismissStale(hosts);
    if (process.platform === "darwin" && app.dock) {
      const sections = buildInbox(hosts, false);
      const needsCount = sections.find((s) => s.attention === "needs_you")?.items.length ?? 0;
      app.dock.setBadge(needsCount > 0 ? String(needsCount) : "");
    }
  });

  hostManager.onNotification((event) => {
    if (!notificationPreferences[event.reason]) return;
    const target = { host: event.host, sessionId: event.session.id };
    if (!isInSight(target)) notifications.show(event);
  });

  if (process.env.MINO_MOCK !== "1") {
    void hostManager.start();
    updates.start();
    powerMonitor.on("resume", () => hostManager.checkConnections());
  }

  createMainWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
}

if (app.requestSingleInstanceLock()) {
  app.on("second-instance", showApp);
  void start();
} else {
  app.quit();
}

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("before-quit", () => {
  hostManager?.dispose();
});
