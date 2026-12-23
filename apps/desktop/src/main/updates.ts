import { app } from "electron";
import electronUpdater from "electron-updater";

const FIRST_CHECK_MS = 10_000;
const CHECK_EVERY_MS = 4 * 60 * 60 * 1000;

export type UpdateState =
  | { kind: "unsupported" }
  | { kind: "current" }
  | { kind: "checking" }
  | { kind: "downloading"; version: string }
  | { kind: "ready"; version: string }
  | { kind: "failed"; message: string };

export class Updates {
  private state: UpdateState = { kind: "current" };
  private readonly isSupported = app.isPackaged && (process.platform !== "linux" || Boolean(process.env.APPIMAGE));

  constructor(private readonly publish: (state: UpdateState) => void) {}

  start(): void {
    if (!this.isSupported) {
      this.set({ kind: "unsupported" });
      return;
    }
    const { autoUpdater } = electronUpdater;
    autoUpdater.disableWebInstaller = true;
    autoUpdater.on("checking-for-update", () => this.set({ kind: "checking" }));
    autoUpdater.on("update-not-available", () => this.set({ kind: "current" }));
    autoUpdater.on("update-available", ({ version }) => this.set({ kind: "downloading", version }));
    autoUpdater.on("update-downloaded", ({ version }) => this.set({ kind: "ready", version }));
    autoUpdater.on("error", (error) => {
      if (this.state.kind !== "ready") this.set({ kind: "failed", message: error.message.split("\n", 1)[0] });
    });
    setTimeout(() => void this.check(), FIRST_CHECK_MS);
    setInterval(() => void this.check(), CHECK_EVERY_MS);
  }

  snapshot(): UpdateState {
    return this.state;
  }

  async check(): Promise<void> {
    if (!this.isSupported || ["checking", "downloading", "ready"].includes(this.state.kind)) return;
    await electronUpdater.autoUpdater.checkForUpdates().catch(() => {});
  }

  install(): void {
    if (this.state.kind === "ready") electronUpdater.autoUpdater.quitAndInstall(true, true);
  }

  private set(state: UpdateState): void {
    this.state = state;
    this.publish(state);
  }
}
