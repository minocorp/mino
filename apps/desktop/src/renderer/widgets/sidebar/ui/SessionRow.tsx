import { cn } from "cn";
import { MoreHorizontal, Pin } from "lucide-react";
import { memo, useState } from "react";
import type { InboxItem } from "@mino/client";

import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@mino/ui/components/dropdown-menu";
import { Kbd } from "@mino/ui/components/kbd";
import { keyOf, openSession, renameSession, SessionStatus, startRenaming, TitleField } from "@/entities/session";
import { SessionMenuItems } from "@/features/session-menu";
import { minoStore, useMino } from "@/shared/model/store";
import { IconButton } from "@/shared/ui/IconButton";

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
          <span title={place} className="max-w-2/5 shrink-0 truncate text-xs text-subtle-foreground">
            {place}
          </span>
        )}
      </button>
      <TrailingSlot item={item} hasActions={hasActions} number={number} />
    </div>
  );
});

function PinMark() {
  return <Pin className="size-3 shrink-0 text-subtle-foreground" />;
}

function usePlaceLabel({ project, hostName, host }: InboxItem): string | null {
  const groupBy = useMino((s) => s.groupBy);
  const isRemote = useMino((s) => s.hosts.some((known) => known.id === host && !known.isLocal));
  const parts = [groupBy !== "project" && project, groupBy !== "host" && isRemote && hostName];
  return parts.filter(Boolean).join(" · ") || null;
}

function TrailingSlot({ item, hasActions, number }: { item: InboxItem; hasActions: boolean; number: number | null }) {
  return (
    <div className="group/slot relative flex size-6 shrink-0 items-center justify-center">
      <div
        className={cn(
          "flex size-full items-center justify-center transition-opacity",
          number !== null && "opacity-0 delay-300",
        )}
      >
        <span className="flex transition-opacity group-hover/row:opacity-0 group-focus-within/slot:opacity-0 group-has-[[data-popup-open]]/slot:opacity-0">
          <SessionStatus item={item} />
        </span>
        <div className="absolute inset-0 opacity-0 transition-opacity group-hover/row:opacity-100 focus-within:opacity-100 has-[[data-popup-open]]:opacity-100">
          {hasActions && <SessionActions item={item} />}
        </div>
      </div>
      {number !== null && (
        <Kbd className="pointer-events-none absolute transition-opacity delay-300 starting:opacity-0">{number}</Kbd>
      )}
    </div>
  );
}

function SessionActions({ item }: { item: InboxItem }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <IconButton label="Session actions" size="icon-xs">
            <MoreHorizontal />
          </IconButton>
        }
      />
      <DropdownMenuContent align="end" className="w-49">
        <SessionMenuItems item={item} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
