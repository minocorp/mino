import path from "node:path";
import { app, BrowserWindow, dialog, ipcMain, Notification, type Rectangle, shell, webContents } from "electron";

import { buildInbox } from "@mino/client";
import type { MethodMap, MethodName } from "@mino/proto";

import { openInEditor } from "./editors";
import { HostManager } from "./host-manager";
import { keepOnApp, openWebLink } from "./links";
import { installAppMenu } from "./menu";
import { DEFAULT_NOTIFICATIONS, describeNotification, type NotificationPreferences } from "./notifications";
import { PreviewManager } from "./preview";
import { WindowStreams } from "./streams";
import { WINDOW_BACKGROUND } from "./window-colors";

let hostManager: HostManager;
const previewManager = new PreviewManager();
const windows = new Set<BrowserWindow>();
const windowStreams = new Map<number, WindowStreams>();
let notificationPreferences = DEFAULT_NOTIFICATIONS;
let pendingFocus: { host: string; sessionId: string } | null = null;

function createMainWindow(): BrowserWindow {
  const isMac = process.platform === "darwin";
  const win = new BrowserWindow({
    width: 1120,
    height: 740,
    minWidth: 760,
    minHeight: 520,
    show: false,
    backgroundColor: WINDOW_BACKGROUND.dark,
    titleBarStyle: isMac ? "hiddenInset" : "default",
    ...(isMac ? { trafficLightPosition: { x: 14, y: 14 } } : {}),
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

  win.once("ready-to-show", () => {
    win.show();
  });

  win.on("enter-full-screen", () => {
    win.webContents.send("mino:fullscreen", true);
  });
  win.on("leave-full-screen", () => {
    win.webContents.send("mino:fullscreen", false);
  });

  win.on("closed", () => {
    windowStreams.get(id)?.closeAll();
    windowStreams.delete(id);
    previewManager.closeAllForWindow(null, id);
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

function showSession(target: { host: string; sessionId: string }): void {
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
  ipcMain.handle("mino:hosts:machine", (_e, hostId: string) => hostManager.machineStatus(hostId));
  ipcMain.handle("mino:daemon:start", () => hostManager.startLocalDaemon());
  ipcMain.handle("mino:daemon:restart", () => hostManager.restartLocalDaemon());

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

  ipcMain.handle("mino:notifications:set", (_e, preferences: NotificationPreferences) => {
    notificationPreferences = preferences;
  });
  ipcMain.on("mino:focus-session:ready", (event) => {
    if (!pendingFocus) return;
    event.sender.send("mino:focus-session", pendingFocus);
    pendingFocus = null;
  });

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
    webContentsCount: webContents.getAllWebContents().length,
    previewCount: previewManager.activeCount(),
    rssBytes: process.memoryUsage().rss,
    isMock: process.env.MINO_MOCK === "1",
  }));
}

app.whenReady().then(async () => {
  hostManager = new HostManager(app.getPath("userData"));
  registerIpc();

  installAppMenu(createMainWindow, (win, command) => {
    const target = win ?? BrowserWindow.getFocusedWindow() ?? [...windows][0];
    target?.webContents.send("mino:command", command);
  });

  hostManager.onHosts((hosts) => {
    for (const win of windows) {
      if (!win.isDestroyed()) {
        win.webContents.send("mino:hosts", hosts);
      }
    }
    if (process.platform === "darwin" && app.dock) {
      const sections = buildInbox(hosts, false);
      const needsCount = sections.find((s) => s.attention === "needs_you")?.items.length ?? 0;
      app.dock.setBadge(needsCount > 0 ? String(needsCount) : "");
    }
  });

  hostManager.onNotification((event) => {
    if (!notificationPreferences[event.reason]) return;
    if (BrowserWindow.getFocusedWindow() || !Notification.isSupported()) return;
    const note = new Notification(describeNotification(event));
    note.on("click", () => showSession({ host: event.host, sessionId: event.session.id }));
    note.show();
  });

  if (process.env.MINO_MOCK !== "1") {
    void hostManager.start();
  }

  createMainWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("before-quit", () => {
  hostManager?.dispose();
});
