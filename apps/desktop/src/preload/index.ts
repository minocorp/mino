import { contextBridge, ipcRenderer } from "electron";
import type { KnownHost } from "@mino/client";
import type { MethodMap, MethodName, Status, MachineSettings } from "@mino/proto";

export interface PreviewBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DiagnosticsInfo {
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

function awaitPort(key: string): Promise<MessagePort> {
  return new Promise((resolve) => {
    portWaiters.set(key, resolve);
  });
}

const minoApi = {
  platform: process.platform,

  snapshotHosts: (): Promise<KnownHost[]> => ipcRenderer.invoke("mino:hosts:snapshot"),
  onHosts: (listener: (hosts: KnownHost[]) => void): (() => void) => {
    const handler = (_e: Electron.IpcRendererEvent, hosts: KnownHost[]) => listener(hosts);
    ipcRenderer.on("mino:hosts", handler);
    return () => ipcRenderer.removeListener("mino:hosts", handler);
  },

  addRemoteHost: (address: string, name?: string): Promise<string> =>
    ipcRenderer.invoke("mino:hosts:add", address, name),
  removeRemoteHost: (hostId: string): Promise<void> =>
    ipcRenderer.invoke("mino:hosts:remove", hostId),
  machineStatus: (
    hostId: string,
  ): Promise<{ status: Status | null; settings: MachineSettings | null; logFile: string }> =>
    ipcRenderer.invoke("mino:hosts:machine", hostId),
  startLocalDaemon: (): Promise<void> => ipcRenderer.invoke("mino:daemon:start"),
  restartLocalDaemon: (): Promise<void> => ipcRenderer.invoke("mino:daemon:restart"),

  rpc: <M extends MethodName>(
    hostId: string,
    method: M,
    params: MethodMap[M]["params"],
  ): Promise<MethodMap[M]["output"]> => ipcRenderer.invoke("mino:rpc", hostId, method, params),

  subscribeSession: async (
    hostId: string,
    sessionId: string,
    onEvent: (event: unknown) => void,
  ): Promise<() => Promise<void>> => {
    const key = `session::${hostId}::${sessionId}`;
    const portPromise = awaitPort(key);
    await ipcRenderer.invoke("mino:session:subscribe", hostId, sessionId);
    const port = await portPromise;
    port.onmessage = (msg) => onEvent(msg.data);
    port.start();
    return async () => {
      port.close();
      await ipcRenderer.invoke("mino:session:unsubscribe", key);
    };
  },

  subscribeTerminal: async (
    hostId: string,
    terminalId: string,
    onEvent: (event: { kind: "snapshot" | "output"; bytes: Uint8Array } | { kind: "exited" }) => void,
  ): Promise<() => Promise<void>> => {
    const key = `terminal::${hostId}::${terminalId}`;
    const portPromise = awaitPort(key);
    await ipcRenderer.invoke("mino:terminal:subscribe", hostId, terminalId);
    const port = await portPromise;
    port.onmessage = (msg) => onEvent(msg.data);
    port.start();
    return async () => {
      port.close();
      await ipcRenderer.invoke("mino:session:unsubscribe", key);
    };
  },

  pickFolder: (): Promise<string | null> => ipcRenderer.invoke("mino:dialog:pick-folder"),
  openExternal: (url: string): Promise<void> => ipcRenderer.invoke("mino:shell:open-external", url),
  openPath: (target: string): Promise<string> => ipcRenderer.invoke("mino:shell:open-path", target),
  openInEditor: (editor: string, targetPath: string): Promise<void> =>
    ipcRenderer.invoke("mino:shell:open-editor", editor, targetPath),

  newWindow: (): Promise<void> => ipcRenderer.invoke("mino:window:new"),
  setThemeBg: (mode: "dark" | "light"): Promise<void> =>
    ipcRenderer.invoke("mino:window:set-theme-bg", mode),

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
    const handler = (_e: Electron.IpcRendererEvent, target: { host: string; sessionId: string }) =>
      listener(target);
    ipcRenderer.on("mino:focus-session", handler);
    return () => ipcRenderer.removeListener("mino:focus-session", handler);
  },

  preview: {
    open: (tabId: string, url: string, bounds: PreviewBounds): Promise<void> =>
      ipcRenderer.invoke("mino:preview:open", tabId, url, bounds),
    navigate: (tabId: string, url: string): Promise<void> =>
      ipcRenderer.invoke("mino:preview:navigate", tabId, url),
    reload: (tabId: string): Promise<void> => ipcRenderer.invoke("mino:preview:reload", tabId),
    setBounds: (tabId: string, bounds: PreviewBounds): Promise<void> =>
      ipcRenderer.invoke("mino:preview:bounds", tabId, bounds),
    hide: (): Promise<void> => ipcRenderer.invoke("mino:preview:hide"),
    close: (tabId: string): Promise<void> => ipcRenderer.invoke("mino:preview:close", tabId),
    screenshot: (tabId: string): Promise<string | null> =>
      ipcRenderer.invoke("mino:preview:screenshot", tabId),
    toggleDevTools: (tabId: string): Promise<void> =>
      ipcRenderer.invoke("mino:preview:devtools", tabId),
  },

  diagnostics: (): Promise<DiagnosticsInfo> => ipcRenderer.invoke("mino:diagnostics"),
};

export type MinoBridgeApi = typeof minoApi;

contextBridge.exposeInMainWorld("mino", minoApi);
