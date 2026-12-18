import { LaptopIcon, ServerIcon } from "lucide-react";

import { ActionMenu, type MenuAction } from "@mino/ui/components/action-menu";
import { cn } from "@mino/ui/lib/utils";

import { AgentIcon } from "../agent-icon";

import type { Grouping, ListItem } from "./list";
import { SessionBadge } from "./session-badge";
import { TitleField } from "./title-field";

type SessionRowProps = {
  item: ListItem;
  grouping: Grouping;
  isCurrent: boolean;
  isHighlighted: boolean;
  now: number;
  actions: readonly (readonly MenuAction[])[];
  isRenaming: boolean;
  onOpen: () => void;
  onRenamed: (title: string) => void;
};

export function SessionRow({
  item,
  grouping,
  isCurrent,
  isHighlighted,
  now,
  actions,
  isRenaming,
  onOpen,
  onRenamed,
}: SessionRowProps) {
  const { session, host, project } = item;
  const isCalling = session.is_unread || session.status === "question";
  const showsHost = grouping === "project" || (grouping !== "host" && !host.isLocal);
  const HostIcon = host.isLocal ? LaptopIcon : ServerIcon;

  return (
    <ActionMenu
      groups={actions}
      render={
        isRenaming ? (
          <div />
        ) : (
          <button type="button" aria-current={isCurrent ? "page" : undefined} onClick={onOpen} />
        )
      }
      className={cn(
        "flex h-full w-full flex-col justify-center rounded-md px-2 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset",
        isCurrent ? "bg-sidebar-accent" : "hover:bg-sidebar-accent/60 data-popup-open:bg-sidebar-accent/60",
        isHighlighted && !isCurrent && "bg-sidebar-accent/60",
        host.isOffline && "opacity-75",
      )}
    >
      <span className="flex items-center gap-2">
        {isRenaming ? (
          <TitleField title={session.title} onDone={onRenamed} />
        ) : (
          <span className={cn("min-w-0 flex-1 truncate", isCalling && "font-medium")}>{session.title}</span>
        )}
        <SessionBadge item={item} grouping={grouping} now={now} />
      </span>
      <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
        <AgentIcon agent={session.agent} className="size-3" />
        {grouping !== "project" && <span className="truncate">{project}</span>}
        {showsHost && (
          <span className="flex min-w-0 items-center gap-1">
            <HostIcon className="size-3 shrink-0" />
            <span className="truncate">{host.name}</span>
          </span>
        )}
      </span>
    </ActionMenu>
  );
}
