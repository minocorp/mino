import { Archive, ArchiveRestore, MoreHorizontal, Pin } from "lucide-react";
import { memo, type ReactNode, useState } from "react";
import type { InboxItem } from "@mino/client";

import { keyOf, openSession, renameSession, startRenaming, toggleArchived } from "@/actions/sessions";
import { IconButton } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Menu } from "@/components/ui/menu";
import { describePullRequest, PullRequestMark } from "@/features/session/PullRequestMark";
import { SessionMenuItems } from "@/features/session/SessionMenuItems";
import { SessionStatus } from "@/features/session/SessionStatus";
import { TitleField } from "@/features/session/TitleField";
import { cn } from "@/lib/cn";
import { minoStore, useMino } from "@/state/store";

export const SessionRow = memo(function SessionRow({
  item,
  isCurrent,
  isMenuOpen,
  number,
}: {
  item: InboxItem;
  isCurrent: boolean;
  isMenuOpen: boolean;
  number: number | null;
}) {
  const [hasActions, setHasActions] = useState(false);
  const [returnsFocus, setReturnsFocus] = useState(false);
  const isRenaming = useMino((s) => s.renamingKey === keyOf(item));
  const place = usePlaceLabel(item);
  const { session } = item;

  if (isRenaming) {
    const finish = (title: string, { byKey }: { byKey: boolean }) => {
      setReturnsFocus(byKey);
      minoStore.getState().setRenamingKey(null);
      void renameSession(item, title);
    };
    return (
      <div className={cn("flex h-7.5 shrink-0 items-center pr-0.5", session.is_pinned ? "pl-2" : "pl-0.5")}>
        {session.is_pinned && <PinMark />}
        <TitleField title={session.title} onDone={finish} />
      </div>
    );
  }

  const isCalling = session.is_unread || session.status === "question";
  const canArchive = !item.isOffline && session.status === "idle";

  return (
    <div
      data-session-key={keyOf(item)}
      data-selected={isCurrent}
      data-popup-open={isMenuOpen || undefined}
      onPointerEnter={() => setHasActions(true)}
      onFocus={() => setHasActions(true)}
      className="row group/row relative h-7.5 shrink-0 pr-1 has-[[data-popup-open]]:bg-state-hover"
    >
      <button
        type="button"
        autoFocus={returnsFocus}
        data-testid={`session-row-${session.id}`}
        aria-current={isCurrent}
        title={describe(item)}
        onClick={() => openSession(item)}
        onDoubleClick={() => startRenaming(item)}
        className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-md pr-2 pl-2 text-left -outline-offset-2"
      >
        {session.is_pinned && <PinMark />}
        <span
          className={cn(
            "min-w-0 flex-1 truncate transition-colors",
            isCalling && "font-medium",
            !isCalling && !isCurrent && "text-foreground/80 group-hover/row:text-foreground",
            item.isOffline && "text-muted-foreground",
          )}
        >
          {session.title}
        </span>
        {place && (
          <span className="max-w-2/5 shrink-0 truncate text-label text-subtle-foreground">
            {place}
          </span>
        )}
      </button>
      <Slot action={hasActions && canArchive && <ArchiveButton item={item} />}>
        {session.pull_request && <PullRequestMark pullRequest={session.pull_request} />}
      </Slot>
      <Slot action={hasActions && <SessionActions item={item} />} number={number}>
        <SessionStatus item={item} />
      </Slot>
    </div>
  );
});

function PinMark() {
  return <Pin className="size-3 shrink-0 text-subtle-foreground" />;
}

function usePlaceLabel({ project, hostName, host }: InboxItem): string | null {
  const groupBy = useMino((s) => s.groupBy);
  const isRemote = useMino((s) => s.hosts.some((known) => known.id === host && !known.isLocal));
  if (groupBy === "status") return null;
  const parts = [groupBy !== "project" && project, groupBy !== "host" && isRemote && hostName];
  return parts.filter(Boolean).join(" · ") || null;
}

function describe({ project, hostName, session }: InboxItem): string {
  const place = [project, hostName].filter(Boolean).join(" · ");
  const pullRequest = session.pull_request && describePullRequest(session.pull_request);
  return [session.title, place, pullRequest].filter(Boolean).join("\n");
}

function Slot({
  children,
  action,
  number = null,
}: {
  children: ReactNode;
  action: ReactNode;
  number?: number | null;
}) {
  return (
    <div className="group/slot relative flex size-5.5 shrink-0 items-center justify-center">
      <div
        className={cn(
          "flex size-full items-center justify-center transition-opacity",
          number !== null && "opacity-0 delay-300",
        )}
      >
        <span
          className={cn(
            "flex transition-opacity",
            action &&
              "group-hover/row:opacity-0 group-focus-within/slot:opacity-0 group-has-[[data-popup-open]]/slot:opacity-0",
          )}
        >
          {children}
        </span>
        <div className="absolute inset-0 opacity-0 transition-opacity group-hover/row:opacity-100 focus-within:opacity-100 has-[[data-popup-open]]:opacity-100">
          {action}
        </div>
      </div>
      {number !== null && (
        <Kbd
          keys={String(number)}
          className="pointer-events-none absolute transition-opacity delay-300 starting:opacity-0"
        />
      )}
    </div>
  );
}

function ArchiveButton({ item }: { item: InboxItem }) {
  const isArchived = item.session.is_archived;
  return (
    <IconButton label={isArchived ? "Unarchive" : "Archive"} size="sm" onClick={() => void toggleArchived(item)}>
      {isArchived ? <ArchiveRestore /> : <Archive />}
    </IconButton>
  );
}

function SessionActions({ item }: { item: InboxItem }) {
  return (
    <Menu
      align="end"
      className="w-49"
      trigger={
        <IconButton label="Session actions" size="sm">
          <MoreHorizontal />
        </IconButton>
      }
    >
      <SessionMenuItems item={item} />
    </Menu>
  );
}
