import { useMemo, useRef, useState } from "react";

import { offsetsOf, useVisibleRange } from "@mino/ui/hooks/use-visible-range";

import { notifyError } from "../notify-error";
import { useNow } from "../use-now";
import { useKnownHosts, useStore, useWorkspace } from "../use-workspace";
import type { SessionRef } from "../workspace";

import { DeleteSessionDialog } from "./delete-session-dialog";
import { noteKeptWorktree } from "./kept-worktree";
import {
  groupSessions,
  isSameSession,
  listSessions,
  searchSessions,
  statusGroup,
  type Held,
  type ListItem,
} from "./list";
import { ListToolbar, type SearchMove } from "./list-toolbar";
import { heightOf, highlightAfter, rowsOf } from "./rows";
import { sessionActions } from "./session-actions";
import { SessionRow } from "./session-row";

const CLOCK_MS = 15_000;
const STEPS: Readonly<Record<Exclude<SearchMove, "open">, number>> = { up: -1, down: 1 };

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
  const [picked, setPicked] = useState<{ query: string; key: string | null }>({ query: "", key: null });

  const content = useRef<HTMLUListElement>(null);

  const { all, found, rows, offsets } = useMemo(() => {
    const listed = listSessions(hosts);
    const matching = searchSessions(listed, query);
    const grouped = rowsOf(groupSessions(matching, grouping, held));
    return { all: listed, found: matching, rows: grouped, offsets: offsetsOf(grouped.map(heightOf)) };
  }, [hosts, query, grouping, held]);
  const { start, end } = useVisibleRange(content, offsets);
  const highlighted = query ? (picked.query === query ? picked.key : highlightAfter(rows, null, 0)) : null;

  const open = (item: ListItem) => {
    setHeld({ ref: item.ref, group: statusGroup(item) });
    onOpen(item.ref);
  };

  const move = (searched: SearchMove) => {
    if (searched === "open") {
      const row = rows.find(({ key }) => key === highlighted);
      if (row?.kind === "item") {
        setQuery("");
        open(row.item);
      }
      return;
    }
    const key = highlightAfter(rows, highlighted, STEPS[searched]);
    setPicked({ query, key });
    reveal(rows.findIndex((row) => row.key === key));
  };

  const reveal = (index: number) => {
    const scroller = content.current?.parentElement;
    if (!scroller || index < 0) {
      return;
    }
    const top = offsets[index];
    const bottom = offsets[index + 1];
    if (top < scroller.scrollTop) {
      scroller.scrollTop = top;
    } else if (bottom > scroller.scrollTop + scroller.clientHeight) {
      scroller.scrollTop = bottom - scroller.clientHeight;
    }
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
    workspace.hosts
      .link(ref.host)
      .deleteSession(ref.id)
      .then((deleted) => noteKeptWorktree(workspace, ref.host, deleted))
      .catch(notifyError);
  };

  const commands = {
    startBeside,
    markRead,
    rename: ({ ref }: ListItem) => setRenaming(ref),
    remove: setDeleting,
  };

  return (
    <>
      <ListToolbar query={query} onQuery={setQuery} onMove={move} onNew={onNew} onAddProject={onAddProject} />
      <nav aria-label="Sessions" className="no-scrollbar min-h-0 flex-1 overflow-y-auto">
        {all.length > 0 && found.length === 0 && (
          <p className="p-2 text-sm text-muted-foreground">No sessions found</p>
        )}
        <ul
          ref={content}
          style={{ paddingTop: offsets[start], paddingBottom: offsets[offsets.length - 1] - offsets[end] }}
        >
          {rows.slice(start, end).map((row) =>
            row.kind === "group" ? (
              <li key={row.key} className="h-9 pt-2">
                <h2 className="flex h-7 items-center justify-between px-2 text-xs font-medium text-muted-foreground">
                  {row.group.name}
                  {row.group.isOffline && <span className="font-normal">Offline</span>}
                </h2>
              </li>
            ) : (
              <li key={row.key} className="h-12.5 pb-0.5">
                <SessionRow
                  item={row.item}
                  grouping={grouping}
                  isCurrent={isSameSession(row.item.ref, current)}
                  isHighlighted={row.key === highlighted}
                  now={now}
                  actions={sessionActions(row.item, commands)}
                  isRenaming={renaming !== null && isSameSession(row.item.ref, renaming)}
                  onOpen={() => open(row.item)}
                  onRenamed={(title) => rename(row.item, title)}
                />
              </li>
            ),
          )}
        </ul>
      </nav>
      {deleting && (
        <DeleteSessionDialog item={deleting} onDelete={() => remove(deleting)} onClosed={() => setDeleting(null)} />
      )}
    </>
  );
}
