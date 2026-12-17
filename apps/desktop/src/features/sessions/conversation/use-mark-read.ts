import { useEffect } from "react";

import { useWorkspace, type FoundSession } from "../use-workspace";

export function useMarkRead(found: FoundSession | null): void {
  const { hosts } = useWorkspace();
  const host = found?.host.id;
  const id = found?.session.id;
  const isUnread = found?.session.is_unread === true && !found.host.isOffline;

  useEffect(() => {
    if (host === undefined || id === undefined || !isUnread) {
      return;
    }
    const markRead = () => {
      if (document.hasFocus()) {
        hosts
          .link(host)
          .markRead(id)
          .catch(() => undefined);
      }
    };
    markRead();
    window.addEventListener("focus", markRead);
    return () => window.removeEventListener("focus", markRead);
  }, [hosts, host, id, isUnread]);
}
