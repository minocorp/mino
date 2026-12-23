import { type BrowserWindow, MessageChannelMain, type WebContents } from "electron";

type Close = () => Promise<void>;
type Subscribe = (post: (message: unknown) => void) => Promise<Close>;

export class WindowStreams {
  private readonly streams = new Map<string, Close>();

  constructor(private readonly win: BrowserWindow) {}

  async open(receiver: WebContents, key: string, subscribe: Subscribe): Promise<void> {
    const { port1, port2 } = new MessageChannelMain();
    port1.start();
    const unsubscribe = await subscribe((message) => port1.postMessage(message));
    const close = async () => {
      port1.close();
      await unsubscribe().catch(() => {});
    };
    if (this.win.isDestroyed()) {
      await close();
      return;
    }
    this.streams.set(key, close);
    receiver.postMessage("mino:port", { key }, [port2]);
  }

  async close(key: string): Promise<void> {
    const close = this.streams.get(key);
    this.streams.delete(key);
    await close?.();
  }

  closeAll(): void {
    for (const key of [...this.streams.keys()]) void this.close(key);
  }
}
