import type { InboxItem } from "@mino/client";

import { StatusMark, type StatusTone } from "./StatusMark";

function toneOf({ isOffline, session }: InboxItem): StatusTone | null {
  if (isOffline) return null;
  if (session.status !== "idle") return session.status;
  return session.is_unread ? "unread" : null;
}

export function SessionStatus({ item }: { item: InboxItem }) {
  const tone = toneOf(item);
  return tone && <StatusMark tone={tone} />;
}
