import { contextBridge, ipcRenderer, webFrame, webUtils } from "electron";
import type { KnownHost } from "@mino/client";
import type { MethodMap, MethodName } from "@mino/proto";

import type { MachineStatus } from "../main/host-manager";
import type { DownloadedImage } from "../main/images";
import type { NotificationPreferences } from "../main/notifications";
import type { UpdateState } from "../main/updates";

export interface PreviewBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DiagnosticsInfo {
  version: string;
  webContentsCount: number;
  previewCount: number;
  rssBytes: number;
  isMock: boolean;
}

const portWaiters = new Map<string, (port: MessagePort) => void>();

ipcRenderer.on("mino:port", (event, payload: { key: string }) => {
  const port = event.ports[0];
  const resolve = portWaiters.get(payload.key);
  if (resolve && port) {
    portWaiters.delete(payload.key);
    resolve(port);
  }
});

async function openStream<Event>(
  channel: "mino:stream:session" | "mino:stream:subagent" | "mino:stream:terminal",
  hostId: string,
  target: string | { session: string; id: string },
  onEvent: (event: Event) => void,
): Promise<() => Promise<void>> {
  const key = crypto.randomUUID();
  const received = new Promise<MessagePort>((resolve) => portWaiters.set(key, resolve));
  try {
    await ipcRenderer.invoke(channel, key, hostId, target);
  } catch (error) {
    portWaiters.delete(key);
    throw error;
  }
  const port = await received;
  port.onmessage = ({ data }) => onEvent(data);
  port.start();
  return async () => {
    port.close();
    await ipcRenderer.invoke("mino:stream:close", key);
  };
}

const minoApi = {
  platform: process.platform,
  zoomFactor: (): number => webFrame.getZoomFactor(),

  snapshotHosts: (): Promise<KnownHost[]> => ipcRenderer.invoke("mino:hosts:snapshot"),
  onHosts: (listener: (hosts: KnownHost[]) => void): (() => void) => {
    const handler = (_e: Electron.IpcRendererEvent, hosts: KnownHost[]) => listener(hosts);
    ipcRenderer.on("mino:hosts", handler);
    return () => ipcRenderer.removeListener("mino:hosts", handler);
  },

  addRemoteHost: (address: string, name?: string): Promise<string> =>
    ipcRenderer.invoke("mino:hosts:add", address, name),
  removeRemoteHost: (hostId: string): Promise<void> => ipcRenderer.invoke("mino:hosts:remove", hostId),
  machineStatus: (hostId: string): Promise<MachineStatus> => ipcRenderer.invoke("mino:hosts:machine", hostId),
  startLocalDaemon: (): Promise<void> => ipcRenderer.invoke("mino:daemon:start"),
  restartLocalDaemon: (): Promise<void> => ipcRenderer.invoke("mino:daemon:restart"),
  restartIdleDaemon: (): Promise<void> => ipcRenderer.invoke("mino:daemon:restart-idle"),

  rpc: <M extends MethodName>(
    hostId: string,
    method: M,
    params: MethodMap[M]["params"],
  ): Promise<MethodMap[M]["output"]> => ipcRenderer.invoke("mino:rpc", hostId, method, params),

  subscribeSession: (
    hostId: string,
    sessionId: string,
    onEvent: (event: unknown) => void,
  ): Promise<() => Promise<void>> => openStream("mino:stream:session", hostId, sessionId, onEvent),
  subscribeSubagent: (
    hostId: string,
    target: { session: string; id: string },
    onEvent: (event: unknown) => void,
  ): Promise<() => Promise<void>> => openStream("mino:stream:subagent", hostId, target, onEvent),
  subscribeTerminal: (
    hostId: string,
    terminalId: string,
    onEvent: (event: { kind: "snapshot" | "output"; bytes: Uint8Array } | { kind: "exited" }) => void,
  ): Promise<() => Promise<void>> => openStream("mino:stream:terminal", hostId, terminalId, onEvent),

  pickFolder: (): Promise<string | null> => ipcRenderer.invoke("mino:dialog:pick-folder"),
  pathForFile: (file: File): string => webUtils.getPathForFile(file),
  imageAsJpeg: async (file: File): Promise<Uint8Array<ArrayBuffer> | null> => {
    const filePath = webUtils.getPathForFile(file);
    return filePath ? ipcRenderer.invoke("mino:image:jpeg", filePath) : null;
  },
  downloadImage: (url: string): Promise<DownloadedImage> => ipcRenderer.invoke("mino:image:download", url),
  openTailscale: (): Promise<void> => ipcRenderer.invoke("mino:tailscale:open"),
  openExternal: (url: string): Promise<void> => ipcRenderer.invoke("mino:shell:open-external", url),
  openLogFile: (): Promise<string> => ipcRenderer.invoke("mino:shell:open-log"),
  openInEditor: (editor: string, targetPath: string): Promise<void> =>
    ipcRenderer.invoke("mino:shell:open-editor", editor, targetPath),

  setNotificationPreferences: (preferences: NotificationPreferences): Promise<void> =>
    ipcRenderer.invoke("mino:notifications:set", preferences),

  setView: (view: {
    session: { host: string; sessionId: string } | null;
    isSidebarShown: boolean;
  }): Promise<void> => ipcRenderer.invoke("mino:window:viewing", view),

  updateState: (): Promise<UpdateState> => ipcRenderer.invoke("mino:update:snapshot"),
  onUpdate: (listener: (state: UpdateState) => void): (() => void) => {
    const handler = (_e: Electron.IpcRendererEvent, state: UpdateState) => listener(state);
    ipcRenderer.on("mino:update", handler);
    return () => ipcRenderer.removeListener("mino:update", handler);
  },
  checkForUpdates: (): Promise<void> => ipcRenderer.invoke("mino:update:check"),
  installUpdate: (): Promise<void> => ipcRenderer.invoke("mino:update:install"),

  newWindow: (): Promise<void> => ipcRenderer.invoke("mino:window:new"),
  setThemeBg: (mode: "dark" | "light"): Promise<void> => ipcRenderer.invoke("mino:window:set-theme-bg", mode),

  onFullscreen: (listener: (isFullscreen: boolean) => void): (() => void) => {
    const handler = (_e: Electron.IpcRendererEvent, full: boolean) => listener(full);
    ipcRenderer.on("mino:fullscreen", handler);
    return () => ipcRenderer.removeListener("mino:fullscreen", handler);
  },

  onCommand: (listener: (command: string) => void): (() => void) => {
    const handler = (_e: Electron.IpcRendererEvent, command: string) => listener(command);
    ipcRenderer.on("mino:command", handler);
    return () => ipcRenderer.removeListener("mino:command", handler);
  },

  onFocusSession: (listener: (target: { host: string; sessionId: string }) => void): (() => void) => {
    const handler = (_e: Electron.IpcRendererEvent, target: { host: string; sessionId: string }) => listener(target);
    ipcRenderer.on("mino:focus-session", handler);
    ipcRenderer.send("mino:focus-session:ready");
    return () => ipcRenderer.removeListener("mino:focus-session", handler);
  },

  preview: {
    open: (tabId: string, url: string, bounds: PreviewBounds): Promise<void> =>
      ipcRenderer.invoke("mino:preview:open", tabId, url, bounds),
    navigate: (tabId: string, url: string): Promise<void> => ipcRenderer.invoke("mino:preview:navigate", tabId, url),
    reload: (tabId: string): Promise<void> => ipcRenderer.invoke("mino:preview:reload", tabId),
    setBounds: (tabId: string, bounds: PreviewBounds): Promise<void> =>
      ipcRenderer.invoke("mino:preview:bounds", tabId, bounds),
    hide: (): Promise<void> => ipcRenderer.invoke("mino:preview:hide"),
    close: (tabId: string): Promise<void> => ipcRenderer.invoke("mino:preview:close", tabId),
    screenshot: (tabId: string): Promise<string | null> => ipcRenderer.invoke("mino:preview:screenshot", tabId),
    toggleDevTools: (tabId: string): Promise<void> => ipcRenderer.invoke("mino:preview:devtools", tabId),
  },

  diagnostics: (): Promise<DiagnosticsInfo> => ipcRenderer.invoke("mino:diagnostics"),
};

export type MinoBridgeApi = typeof minoApi;

contextBridge.exposeInMainWorld("mino", minoApi);
