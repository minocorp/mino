import type { InboxItem } from "@mino/client";

export function isArchiveSuggested({ session, isOffline }: InboxItem): boolean {
  return Boolean(session.is_archive_suggested) && !isOffline;
}
