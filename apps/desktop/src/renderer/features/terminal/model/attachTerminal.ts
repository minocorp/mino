import type { Terminal } from "@xterm/xterm";

import { bridgeSync, rpc } from "@/shared/api/bridge";
import { errorMessage } from "@/shared/lib/errors";

export function attachTerminal(
  terminal: Terminal,
  { host, id, onExited }: { host: string; id: string; onExited: () => void },
): () => void {
  let isDetached = false;

  const input = terminal.onData((data) => {
    void rpc(host, "terminals/write", { id, data }).catch(() => {});
  });
  const resize = terminal.onResize((size) => {
    void rpc(host, "terminals/resize", { id, size }).catch(() => {});
  });

  const subscription = bridgeSync().subscribeTerminal(host, id, (event) => {
    if (isDetached) return;
    if (event.kind === "exited") {
      onExited();
      return;
    }
    if (event.kind === "snapshot") terminal.reset();
    terminal.write(event.bytes);
  });
  subscription.catch((error) => {
    if (!isDetached) terminal.writeln(`\x1b[31mCould not attach the terminal: ${errorMessage(error)}\x1b[0m`);
  });

  return () => {
    isDetached = true;
    input.dispose();
    resize.dispose();
    void subscription.then((unsubscribe) => unsubscribe()).catch(() => {});
  };
}
