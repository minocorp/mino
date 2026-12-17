import { Channel, invoke } from "@tauri-apps/api/core";

import type { OpenLink } from "./link";

type LinkMessage = { kind: "line"; line: string } | { kind: "closed"; reason: string };

export const tauriLink: OpenLink = async (endpoint, handlers) => {
  const channel = new Channel<LinkMessage>();
  channel.onmessage = (message) => {
    if (message.kind === "line") {
      handlers.onLine(message.line);
    } else if (message.kind === "closed") {
      handlers.onClosed(message.reason);
    }
  };
  const id = await invoke<number>("link_open", { endpoint, channel });
  return {
    send: (line) => invoke<void>("link_send", { id, line }),
    close: () => {
      void invoke("link_close", { id });
    },
  };
};
