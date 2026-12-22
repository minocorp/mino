export interface FrameTransport {
  send(line: string): void;
  onLine(listener: (line: string) => void): () => void;
  onClose(listener: (reason?: string) => void): () => void;
  close(): void;
}

export class WebSocketTransport implements FrameTransport {
  private readonly socket: WebSocket;
  private readonly lineListeners = new Set<(line: string) => void>();
  private readonly closeListeners = new Set<(reason?: string) => void>();
  private closed = false;

  constructor(url: string) {
    this.socket = new WebSocket(url);
    this.socket.addEventListener("message", (event) => {
      if (typeof event.data === "string") {
        for (const listener of this.lineListeners) {
          listener(event.data);
        }
      }
    });
    this.socket.addEventListener("close", (event) => {
      this.emitClose(event.reason || "connection closed");
    });
    this.socket.addEventListener("error", () => {
      this.emitClose("websocket error");
    });
  }

  ready(): Promise<void> {
    if (this.socket.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const onOpen = () => {
        cleanup();
        resolve();
      };
      const onError = () => {
        cleanup();
        reject(new Error("failed to connect websocket"));
      };
      const cleanup = () => {
        this.socket.removeEventListener("open", onOpen);
        this.socket.removeEventListener("error", onError);
        this.socket.removeEventListener("close", onError);
      };
      this.socket.addEventListener("open", onOpen);
      this.socket.addEventListener("error", onError);
      this.socket.addEventListener("close", onError);
    });
  }

  send(line: string): void {
    if (this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(line);
    }
  }

  onLine(listener: (line: string) => void): () => void {
    this.lineListeners.add(listener);
    return () => this.lineListeners.delete(listener);
  }

  onClose(listener: (reason?: string) => void): () => void {
    this.closeListeners.add(listener);
    return () => this.closeListeners.delete(listener);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.socket.close();
  }

  private emitClose(reason?: string): void {
    if (this.closed) return;
    this.closed = true;
    for (const listener of this.closeListeners) {
      listener(reason);
    }
  }
}
