import { type BrowserWindow, type Rectangle, WebContentsView } from "electron";

interface ManagedPreview {
  windowId: number;
  tabId: string;
  view: WebContentsView;
  attached: boolean;
}

export class PreviewManager {
  private readonly previews = new Map<string, ManagedPreview>();

  private key(windowId: number, tabId: string): string {
    return `${windowId}::${tabId}`;
  }

  open(win: BrowserWindow, tabId: string, url: string, bounds: Rectangle): void {
    const k = this.key(win.id, tabId);
    let entry = this.previews.get(k);
    if (!entry) {
      const view = new WebContentsView({
        webPreferences: {
          sandbox: true,
          contextIsolation: true,
          nodeIntegration: false,
        },
      });
      entry = { windowId: win.id, tabId, view, attached: false };
      this.previews.set(k, entry);
      if (isAllowedPreviewUrl(url)) {
        void view.webContents.loadURL(url);
      }
    }
    this.hideAllForWindow(win, tabId);
    if (!entry.attached) {
      win.contentView.addChildView(entry.view);
      entry.attached = true;
    }
    entry.view.setBounds(bounds);
  }

  navigate(windowId: number, tabId: string, url: string): void {
    const entry = this.previews.get(this.key(windowId, tabId));
    if (entry && isAllowedPreviewUrl(url)) {
      void entry.view.webContents.loadURL(url);
    }
  }

  reload(windowId: number, tabId: string): void {
    const entry = this.previews.get(this.key(windowId, tabId));
    entry?.view.webContents.reload();
  }

  setBounds(windowId: number, tabId: string, bounds: Rectangle): void {
    const entry = this.previews.get(this.key(windowId, tabId));
    if (entry?.attached) {
      entry.view.setBounds(bounds);
    }
  }

  hideAllForWindow(win: BrowserWindow, exceptTabId?: string): void {
    for (const entry of this.previews.values()) {
      if (entry.windowId === win.id && entry.tabId !== exceptTabId && entry.attached) {
        win.contentView.removeChildView(entry.view);
        entry.attached = false;
      }
    }
  }

  async captureScreenshot(windowId: number, tabId: string): Promise<string | null> {
    const entry = this.previews.get(this.key(windowId, tabId));
    if (!entry) return null;
    const image = await entry.view.webContents.capturePage();
    return image.toPNG().toString("base64");
  }

  toggleDevTools(windowId: number, tabId: string): void {
    const entry = this.previews.get(this.key(windowId, tabId));
    if (!entry) return;
    if (entry.view.webContents.isDevToolsOpened()) {
      entry.view.webContents.closeDevTools();
    } else {
      entry.view.webContents.openDevTools({ mode: "detach" });
    }
  }

  close(win: BrowserWindow | null, tabId: string, windowId: number): void {
    const k = this.key(windowId, tabId);
    const entry = this.previews.get(k);
    if (!entry) return;
    if (win && !win.isDestroyed() && entry.attached) {
      win.contentView.removeChildView(entry.view);
    }
    if (!entry.view.webContents.isDestroyed()) {
      entry.view.webContents.close();
    }
    this.previews.delete(k);
  }

  closeAllForWindow(win: BrowserWindow | null, windowId: number): void {
    for (const entry of [...this.previews.values()]) {
      if (entry.windowId === windowId) {
        this.close(win, entry.tabId, windowId);
      }
    }
  }

  activeCount(): number {
    return this.previews.size;
  }
}

function isAllowedPreviewUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      (url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]")
    );
  } catch {
    return false;
  }
}
