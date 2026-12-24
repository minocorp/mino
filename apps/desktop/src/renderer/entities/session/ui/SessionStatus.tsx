import type { InboxItem } from "@mino/client";

import { StatusMark, type StatusTone } from "./StatusMark";

function toneOf({ isOffline, session }: InboxItem): StatusTone | null {
  if (isOffline) return null;
  if (session.status !== "idle") return session.status;
  if (session.is_unread) return "unread";
  return session.background?.length ? "background" : null;
}

export function SessionStatus({ item }: { item: InboxItem }) {
  const tone = toneOf(item);
  return tone && <StatusMark tone={tone} />;
}
