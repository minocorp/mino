import type { InboxItem } from "@mino/client";

import {
  markRead,
  markUnread,
  startRenaming,
  toggleArchived,
  togglePinned,
} from "@/actions/sessions";
import { bridgeSync } from "@/client/bridge";
import { MenuDivider, MenuItem } from "@/components/ui/menu";
import { copyText } from "@/lib/clipboard";
import { openOverlay } from "@/state/overlay";
import { minoStore } from "@/state/store";

export function SessionMenuItems({ item }: { item: InboxItem }) {
  if (item.isOffline) return <CopyItems item={item} />;

  const { host, project, session } = item;
  const pullRequest = session.pull_request;
  const startBeside = () => minoStore.getState().startBeside(host, session.project ?? null);

  return (
    <>
      {pullRequest && (
        <>
          <MenuItem
            title={`Open Pull Request #${pullRequest.number}`}
            onClick={() => void bridgeSync().openExternal(pullRequest.url)}
          />
          <MenuDivider />
        </>
      )}
      <MenuItem title={project ? `New Session in ${project}` : "New Session"} onClick={startBeside} />
      <MenuDivider />
      {session.is_unread ? (
        <MenuItem title="Mark as Read" onClick={() => markRead(item)} />
      ) : (
        <MenuItem title="Mark as Unread" onClick={() => markUnread(item)} />
      )}
      <MenuItem title={session.is_pinned ? "Unpin" : "Pin to Top"} onClick={() => togglePinned(item)} />
      <MenuItem title={session.is_archived ? "Unarchive" : "Archive"} onClick={() => void toggleArchived(item)} />
      <MenuItem title="Rename" onClick={() => startRenaming(item)} />
      <MenuDivider />
      <CopyItems item={item} />
      <MenuDivider />
      <MenuItem title="Delete…" isDestructive onClick={() => openOverlay({ kind: "deleteSession", item })} />
    </>
  );
}

function CopyItems({ item: { session } }: { item: InboxItem }) {
  return (
    <>
      <MenuItem title="Copy Name" onClick={() => copyText(session.title)} />
      <MenuItem title="Copy Session ID" onClick={() => copyText(session.id)} />
    </>
  );
}
