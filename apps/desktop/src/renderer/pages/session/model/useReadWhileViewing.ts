import { useEffect } from "react";
import type { InboxItem } from "@mino/client";

import { getActiveItem, keyOf, markRead } from "@/entities/session";

export function useReadWhileViewing(item: InboxItem): void {
  const key = keyOf(item);
  const { status } = item.session;

  useEffect(() => {
    const read = () => {
      const active = getActiveItem();
      if (active?.session.is_unread && !active.isOffline) markRead(active);
    };
    if (document.hasFocus()) {
      read();
      return;
    }
    window.addEventListener("focus", read, { once: true });
    return () => window.removeEventListener("focus", read);
  }, [key, status]);
}
