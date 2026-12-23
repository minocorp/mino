import { type MouseEvent, useCallback, useMemo, useState } from "react";
import { buildInbox, type InboxItem } from "@mino/client";

import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from "@mino/ui/components/context-menu";
import { keyOf, openSession, useActiveItem } from "@/entities/session";
import { SessionMenuItems } from "@/features/session-menu";
import { minoStore, useMino } from "@/shared/model/store";
import { attentionOfItem, groupSessions, type HeldItem } from "../model/groupSessions";
import { GroupHeader } from "./GroupHeader";
import { SessionRow } from "./SessionRow";
import { SidebarActions } from "./SidebarActions";

export function SessionList() {
  const hosts = useMino((s) => s.hosts);
  const groupBy = useMino((s) => s.groupBy);
  const sortBy = useMino((s) => s.sortBy);
  const showArchived = useMino((s) => s.showArchived);
  const collapsedGroups = useMino((s) => s.collapsedGroups);
  const activeItem = useActiveItem();
  const [held, setHeld] = useState<HeldItem | null>(null);
  const [menuItem, setMenuItem] = useState<InboxItem | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const items = useMemo(
    () => buildInbox(hosts, showArchived).flatMap((section) => section.items),
    [hosts, showArchived],
  );
  const groups = useMemo(() => groupSessions(items, { groupBy, sortBy, held }), [items, groupBy, sortBy, held]);

  const open = useCallback((item: InboxItem) => {
    setHeld({ key: keyOf(item), attention: attentionOfItem(item) });
    openSession(item);
  }, []);

  const pickMenuItem = (event: MouseEvent) => {
    const row = (event.target as Element).closest<HTMLElement>("[data-session-key]");
    const item = items.find((each) => keyOf(each) === row?.dataset.sessionKey);
    if (item) setMenuItem(item);
    else event.stopPropagation();
  };

  const activeKey = activeItem && keyOf(activeItem);
  const menuKey = isMenuOpen && menuItem ? keyOf(menuItem) : null;

  return (
    <ContextMenu onOpenChange={setIsMenuOpen}>
      <ContextMenuTrigger
        render={
          <div
            onContextMenuCapture={pickMenuItem}
            className="no-scrollbar flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pt-2"
          >
            {groups.length === 0 && <GroupHeader title="Sessions" actions={<SidebarActions />} />}
            {groups.map((group, index) => {
              const isCollapsed = group.isCollapsible && Boolean(collapsedGroups[group.key]);
              return (
                <section key={group.key} className="flex flex-col gap-px">
                  <GroupHeader
                    title={group.label}
                    isCollapsed={isCollapsed}
                    onToggle={
                      group.isCollapsible ? () => minoStore.getState().toggleGroupCollapsed(group.key) : undefined
                    }
                    actions={index === 0 && <SidebarActions />}
                  />
                  {!isCollapsed &&
                    group.items.map((item) => (
                      <SessionRow
                        key={keyOf(item)}
                        item={item}
                        isCurrent={keyOf(item) === activeKey}
                        isMenuOpen={keyOf(item) === menuKey}
                        onOpen={open}
                      />
                    ))}
                </section>
              );
            })}
          </div>
        }
      />
      <ContextMenuContent className="w-49">{menuItem && <SessionMenuItems item={menuItem} />}</ContextMenuContent>
    </ContextMenu>
  );
}
