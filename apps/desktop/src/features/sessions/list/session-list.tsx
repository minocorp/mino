import { useState } from "react";

import { notifyError } from "../notify-error";
import { useNow } from "../use-now";
import { useKnownHosts, useStore, useWorkspace } from "../use-workspace";
import { keyOf, type SessionRef } from "../workspace";

import { DeleteSessionDialog } from "./delete-session-dialog";
import {
  groupSessions,
  isSameSession,
  listSessions,
  searchSessions,
  statusGroup,
  type Held,
  type ListItem,
} from "./list";
import { ListToolbar } from "./list-toolbar";
import { sessionActions } from "./session-actions";
import { SessionRow } from "./session-row";

const CLOCK_MS = 15_000;

type SessionListProps = {
  current: SessionRef | null;
  onOpen: (ref: SessionRef) => void;
  onNew: () => void;
  onAddProject: () => void;
};

export function SessionList({ current, onOpen, onNew, onAddProject }: SessionListProps) {
  const workspace = useWorkspace();
  const grouping = useStore(workspace.grouping);
  const hosts = useKnownHosts();
  const now = useNow(CLOCK_MS);
  const [query, setQuery] = useState("");
  const [held, setHeld] = useState<Held | null>(null);
  const [renaming, setRenaming] = useState<SessionRef | null>(null);
  const [deleting, setDeleting] = useState<ListItem | null>(null);

  const all = listSessions(hosts);
  const found = searchSessions(all, query);

  const open = (item: ListItem) => {
    setHeld({ ref: item.ref, group: statusGroup(item) });
    onOpen(item.ref);
  };

  const startBeside = ({ ref, session }: ListItem) => {
    workspace.place.set({ host: ref.host, project: session.project ?? null });
    onNew();
  };

  const markRead = ({ ref }: ListItem) => {
    workspace.hosts.link(ref.host).markRead(ref.id).catch(notifyError);
  };

  const rename = ({ ref, session }: ListItem, title: string) => {
    setRenaming(null);
    if (title.trim() && title !== session.title) {
      workspace.hosts.link(ref.host).renameSession(ref.id, title).catch(notifyError);
    }
  };

  const remove = ({ ref }: ListItem) => {
    workspace.hosts.link(ref.host).deleteSession(ref.id).catch(notifyError);
  };

  const commands = {
    startBeside,
    markRead,
    rename: ({ ref }: ListItem) => setRenaming(ref),
    remove: setDeleting,
  };

  return (
    <>
      <ListToolbar query={query} onQuery={setQuery} onNew={onNew} onAddProject={onAddProject} />
      <nav aria-label="Sessions" className="no-scrollbar min-h-0 flex-1 overflow-y-auto">
        {all.length > 0 && found.length === 0 && (
          <p className="p-2 text-sm text-muted-foreground">No sessions found</p>
        )}
        {groupSessions(found, grouping, held).map((group) => (
          <section key={group.name} aria-label={group.name || undefined}>
            {group.name && (
              <h2 className="mt-2 flex h-7 items-center justify-between px-2 text-xs font-medium text-muted-foreground">
                {group.name}
                {group.isOffline && <span className="font-normal">Offline</span>}
              </h2>
            )}
            <ul className="flex flex-col gap-0.5">
              {group.items.map((item) => (
                <li key={keyOf(item.ref)}>
                  <SessionRow
                    item={item}
                    grouping={grouping}
                    isCurrent={isSameSession(item.ref, current)}
                    now={now}
                    actions={sessionActions(item, commands)}
                    isRenaming={renaming !== null && isSameSession(item.ref, renaming)}
                    onOpen={() => open(item)}
                    onRenamed={(title) => rename(item, title)}
                  />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </nav>
      {deleting && (
        <DeleteSessionDialog item={deleting} onDelete={() => remove(deleting)} onClosed={() => setDeleting(null)} />
      )}
    </>
  );
}
