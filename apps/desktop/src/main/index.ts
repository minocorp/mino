import { spawn } from "node:child_process";
import path from "node:path";
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  MessageChannelMain,
  Notification,
  type Rectangle,
  shell,
  webContents,
} from "electron";

import { buildInbox } from "@mino/client";
import type { MethodMap, MethodName } from "@mino/proto";

import { HostManager } from "./host-manager";
import { installAppMenu } from "./menu";
import { PreviewManager } from "./preview";

const DARK_SIDEBAR_HEX = "#1e1e20";
const LIGHT_SIDEBAR_HEX = "#f3f3f5";

let hostManager: HostManager;
const previewManager = new PreviewManager();
const windows = new Set<BrowserWindow>();
const windowSubscriptions = new Map<number, Map<string, () => Promise<void>>>();

function createMainWindow(): BrowserWindow {
  const isMac = process.platform === "darwin";
  const win = new BrowserWindow({
    width: 1120,
    height: 740,
    minWidth: 760,
    minHeight: 520,
    show: false,
    backgroundColor: DARK_SIDEBAR_HEX,
    titleBarStyle: isMac ? "hiddenInset" : "default",
    ...(isMac ? { trafficLightPosition: { x: 14, y: 14 } } : {}),
    webPreferences: {
      preload: path.join(__dirname, "../preload/index.cjs"),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  windows.add(win);
  windowSubscriptions.set(win.id, new Map());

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
    const subs = windowSubscriptions.get(win.id);
    if (subs) {
      for (const unsub of subs.values()) {
        void unsub().catch(() => {});
      }
      windowSubscriptions.delete(win.id);
    }
    previewManager.closeAllForWindow(null, win.id);
    windows.delete(win);
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    void win.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    void win.loadFile(path.join(__dirname, "../renderer/index.html"));
  }
  return win;
}

function registerIpc(): void {
  ipcMain.handle("mino:hosts:snapshot", () => hostManager.snapshot());
  ipcMain.handle("mino:hosts:add", (_e, address: string, name?: string) =>
    hostManager.addRemoteHost(address, name),
  );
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

  ipcMain.handle("mino:session:subscribe", async (event, hostId: string, sessionId: string) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) return null;
    const key = `session::${hostId}::${sessionId}`;
    const subs = windowSubscriptions.get(win.id);
    const prev = subs?.get(key);
    if (prev) {
      await prev().catch(() => {});
      subs?.delete(key);
    }

    const { port1, port2 } = new MessageChannelMain();
    port1.start();

    const unsub = await hostManager.subscribeSession(hostId, sessionId, (ev) => {
      if (!win.isDestroyed()) {
        port1.postMessage(ev);
      }
    });

    const cleanup = async () => {
      port1.close();
      await unsub();
    };
    subs?.set(key, cleanup);
    event.sender.postMessage("mino:port", { key }, [port2]);
    return key;
  });

  ipcMain.handle("mino:session:unsubscribe", async (event, key: string) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) return;
    const subs = windowSubscriptions.get(win.id);
    const unsub = subs?.get(key);
    if (unsub) {
      subs?.delete(key);
      await unsub().catch(() => {});
    }
  });

  ipcMain.handle("mino:terminal:subscribe", async (event, hostId: string, terminalId: string) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) return null;
    const key = `terminal::${hostId}::${terminalId}`;
    const subs = windowSubscriptions.get(win.id);
    const prev = subs?.get(key);
    if (prev) {
      await prev().catch(() => {});
      subs?.delete(key);
    }

    const { port1, port2 } = new MessageChannelMain();
    port1.start();

    const unsub = await hostManager.subscribeTerminal(hostId, terminalId, (ev) => {
      if (win.isDestroyed()) return;
      if (ev.kind === "exited") {
        port1.postMessage({ kind: "exited" });
      } else {
        const bytes = Buffer.from(ev.data, "base64");
        port1.postMessage({ kind: ev.kind, bytes });
      }
    });

    const cleanup = async () => {
      port1.close();
      await unsub();
    };
    subs?.set(key, cleanup);
    event.sender.postMessage("mino:port", { key }, [port2]);
    return key;
  });

  ipcMain.handle("mino:dialog:pick-folder", async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const options: Electron.OpenDialogOptions = {
      properties: ["openDirectory", "createDirectory"],
    };
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
    return result.canceled ? null : (result.filePaths[0] ?? null);
  });

  ipcMain.handle("mino:shell:open-external", (_e, target: string) => shell.openExternal(target));
  ipcMain.handle("mino:shell:open-path", (_e, target: string) => shell.openPath(target));
  ipcMain.handle("mino:shell:open-editor", (_e, editor: string, targetPath: string) => {
    if (editor === "finder") {
      shell.showItemInFolder(targetPath);
      return;
    }
    const cmd = editor === "vscode" ? "code" : editor;
    const child = spawn(cmd, [targetPath], { detached: true, stdio: "ignore" });
    child.unref();
  });

  ipcMain.handle("mino:window:new", () => {
    createMainWindow();
  });

  ipcMain.handle("mino:window:set-theme-bg", (event, mode: "dark" | "light") => {
    const win = BrowserWindow.fromWebContents(event.sender);
    win?.setBackgroundColor(mode === "dark" ? DARK_SIDEBAR_HEX : LIGHT_SIDEBAR_HEX);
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

  hostManager.onNotification(({ host, session, reason }) => {
    const focused = BrowserWindow.getFocusedWindow();
    if (focused) return;
    if (!Notification.isSupported()) return;
    const title =
      reason === "question"
        ? `Question · ${session.title}`
        : reason === "failed"
          ? `Failed · ${session.title}`
          : `Finished · ${session.title}`;
    const body =
      reason === "question"
        ? "Waiting for your answer"
        : reason === "failed"
          ? "The turn failed and needs attention"
          : "Agent finished its turn";
    const note = new Notification({ title, body });
    note.on("click", () => {
      const win = [...windows][0] ?? createMainWindow();
      win.show();
      win.focus();
      win.webContents.send("mino:focus-session", { host, sessionId: session.id });
    });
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
