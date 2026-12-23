import type { InboxItem } from "@mino/client";

import { DropdownMenuItem, DropdownMenuSeparator } from "@mino/ui/components/dropdown-menu";
import { markRead, markUnread, startRenaming, toggleArchived, togglePinned } from "@/entities/session";
import { bridgeSync } from "@/shared/api/bridge";
import { copyText } from "@/shared/lib/clipboard";
import { openOverlay } from "@/shared/model/overlay";
import { minoStore } from "@/shared/model/store";

export function SessionMenuItems({ item }: { item: InboxItem }) {
  if (item.isOffline) return <CopyItems item={item} />;

  const { host, project, session } = item;
  const pullRequest = session.pull_request;
  const startBeside = () => minoStore.getState().startBeside(host, session.project ?? null);

  return (
    <>
      {pullRequest && (
        <>
          <DropdownMenuItem onClick={() => void bridgeSync().openExternal(pullRequest.url)}>
            {`Open Pull Request #${pullRequest.number}`}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
        </>
      )}
      <DropdownMenuItem onClick={startBeside}>{project ? `New Session in ${project}` : "New Session"}</DropdownMenuItem>
      <DropdownMenuSeparator />
      {session.is_unread ? (
        <DropdownMenuItem onClick={() => markRead(item)}>Mark as Read</DropdownMenuItem>
      ) : (
        <DropdownMenuItem onClick={() => markUnread(item)}>Mark as Unread</DropdownMenuItem>
      )}
      <DropdownMenuItem onClick={() => togglePinned(item)}>
        {session.is_pinned ? "Unpin" : "Pin to Top"}
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => void toggleArchived(item)}>
        {session.is_archived ? "Unarchive" : "Archive"}
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => startRenaming(item)}>Rename</DropdownMenuItem>
      <DropdownMenuSeparator />
      <CopyItems item={item} />
      <DropdownMenuSeparator />
      <DropdownMenuItem variant="destructive" onClick={() => openOverlay({ kind: "deleteSession", item })}>
        Delete…
      </DropdownMenuItem>
    </>
  );
}

function CopyItems({ item: { session } }: { item: InboxItem }) {
  return (
    <>
      <DropdownMenuItem onClick={() => copyText(session.title)}>Copy Name</DropdownMenuItem>
      <DropdownMenuItem onClick={() => copyText(session.id)}>Copy Session ID</DropdownMenuItem>
    </>
  );
}
