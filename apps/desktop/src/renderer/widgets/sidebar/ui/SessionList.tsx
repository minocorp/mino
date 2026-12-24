import { cn } from "cn";
import { type MouseEvent, useState } from "react";
import type { InboxItem } from "@mino/client";

import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from "@mino/ui/components/context-menu";
import { keyOf, useActiveItem } from "@/entities/session";
import { SessionMenuItems } from "@/features/session-menu";
import { minoStore, useMino } from "@/shared/model/store";
import type { ProjectGroup, SessionGroup } from "../model/groupSessions";
import { isGroupCollapsed, isProjectGroup, useNumberedKeys, useSidebarGroups } from "../model/sidebar";
import { GroupHeader } from "./GroupHeader";
import { ProjectMenuItems } from "./ProjectMenuItems";
import { ProjectRow } from "./ProjectRow";
import { SessionRow } from "./SessionRow";
import { SidebarActions } from "./SidebarActions";

type MenuTarget = { kind: "session"; item: InboxItem } | { kind: "project"; group: ProjectGroup };

export function SessionList() {
  const groups = useSidebarGroups();
  const numberedKeys = useNumberedKeys();
  const collapsedGroups = useMino((s) => s.collapsedGroups);
  const isByProject = useMino((s) => s.groupBy === "project");
  const activeItem = useActiveItem();
  const [menuTarget, setMenuTarget] = useState<MenuTarget | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const pickMenuTarget = (event: MouseEvent) => {
    const target = findMenuTarget(event.target as Element, groups);
    if (target) setMenuTarget(target);
    else event.stopPropagation();
  };

  const activeKey = activeItem && keyOf(activeItem);
  const openTarget = isMenuOpen ? menuTarget : null;
  const menuSessionKey = openTarget?.kind === "session" ? keyOf(openTarget.item) : null;
  const menuGroupKey = openTarget?.kind === "project" ? openTarget.group.key : null;

  const numberOf = (item: InboxItem) => {
    const index = numberedKeys?.indexOf(keyOf(item)) ?? -1;
    return index < 0 ? null : index + 1;
  };

  return (
    <ContextMenu onOpenChange={setIsMenuOpen}>
      <ContextMenuTrigger
        render={
          <div
            onContextMenuCapture={pickMenuTarget}
            className={cn(
              "no-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto pt-3",
              isByProject ? "gap-px" : "gap-4",
            )}
          >
            {(isByProject || groups.length === 0) && (
              <GroupHeader title={isByProject ? "Projects" : "Sessions"} actions={<SidebarActions />} />
            )}
            {groups.map((group, index) => {
              const isCollapsed = isGroupCollapsed(group, collapsedGroups);
              return (
                <section key={group.key} className="flex flex-col gap-px">
                  {isProjectGroup(group) ? (
                    <ProjectRow group={group} isCollapsed={isCollapsed} isMenuOpen={group.key === menuGroupKey} />
                  ) : (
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
                  )}
                  {isByProject && !isCollapsed && group.items.length === 0 && (
                    <p className="flex h-8 items-center pl-8 text-muted-foreground">No sessions</p>
                  )}
                  {!isCollapsed &&
                    group.items.map((item) => (
                      <SessionRow
                        key={keyOf(item)}
                        item={item}
                        isCurrent={keyOf(item) === activeKey}
                        isMenuOpen={keyOf(item) === menuSessionKey}
                        isNested={isByProject}
                        number={numberOf(item)}
                      />
                    ))}
                </section>
              );
            })}
          </div>
        }
      />
      <ContextMenuContent className="w-49">
        {menuTarget?.kind === "session" && <SessionMenuItems item={menuTarget.item} />}
        {menuTarget?.kind === "project" && <ProjectMenuItems group={menuTarget.group} />}
      </ContextMenuContent>
    </ContextMenu>
  );
}

function findMenuTarget(element: Element, groups: SessionGroup[]): MenuTarget | null {
  const { sessionKey, groupKey } =
    element.closest<HTMLElement>("[data-session-key], [data-group-key]")?.dataset ?? {};
  const item = groups.flatMap((group) => group.items).find((each) => keyOf(each) === sessionKey);
  if (item) return { kind: "session", item };
  const group = groups.find(({ key }) => key === groupKey);
  return group && isProjectGroup(group) ? { kind: "project", group } : null;
}
