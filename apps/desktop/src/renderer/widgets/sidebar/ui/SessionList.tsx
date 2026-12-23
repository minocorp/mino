import { type MouseEvent, useState } from "react";
import type { InboxItem } from "@mino/client";

import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from "@mino/ui/components/context-menu";
import { keyOf, useActiveItem } from "@/entities/session";
import { SessionMenuItems } from "@/features/session-menu";
import { minoStore, useMino } from "@/shared/model/store";
import { isGroupCollapsed, useNumberedKeys, useSidebarGroups } from "../model/sidebar";
import { GroupHeader } from "./GroupHeader";
import { SessionRow } from "./SessionRow";
import { SidebarActions } from "./SidebarActions";

export function SessionList() {
  const groups = useSidebarGroups();
  const numberedKeys = useNumberedKeys();
  const collapsedGroups = useMino((s) => s.collapsedGroups);
  const activeItem = useActiveItem();
  const [menuItem, setMenuItem] = useState<InboxItem | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const pickMenuItem = (event: MouseEvent) => {
    const row = (event.target as Element).closest<HTMLElement>("[data-session-key]");
    const items = groups.flatMap((group) => group.items);
    const item = items.find((each) => keyOf(each) === row?.dataset.sessionKey);
    if (item) setMenuItem(item);
    else event.stopPropagation();
  };

  const activeKey = activeItem && keyOf(activeItem);
  const menuKey = isMenuOpen && menuItem ? keyOf(menuItem) : null;

  const numberOf = (item: InboxItem) => {
    const index = numberedKeys?.indexOf(keyOf(item)) ?? -1;
    return index < 0 ? null : index + 1;
  };

  return (
    <ContextMenu onOpenChange={setIsMenuOpen}>
      <ContextMenuTrigger
        render={
          <div
            onContextMenuCapture={pickMenuItem}
            className="no-scrollbar flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pt-3"
          >
            {groups.length === 0 && <GroupHeader title="Sessions" actions={<SidebarActions />} />}
            {groups.map((group, index) => {
              const isCollapsed = isGroupCollapsed(group, collapsedGroups);
              return (
                <section key={group.key} className="flex flex-col gap-px">
                  <GroupHeader
                    title={group.label}
                    count={group.items.length}
                    tone={group.key === "needs_you" ? "warning" : undefined}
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
                        number={numberOf(item)}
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
