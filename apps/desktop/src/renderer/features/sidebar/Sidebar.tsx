import {
  ChevronDown,
  ChevronRight,
  FolderPlus,
  MoreHorizontal,
  Pin,
  Plus,
  Settings,
  SlidersHorizontal,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { buildInbox, type InboxItem } from "@mino/client";
import { type GroupBy, sessionKey, type SortBy } from "@mino/state";

import { bridgeSync } from "../../client/bridge";
import { cn } from "../../lib/utils";
import { minoStore, useMino } from "../../state/useStore";
import { IconButton } from "../../components/ui/button";
import { ContextMenuPortal, useContextMenu } from "../../components/ui/context-menu";
import { BreathingDot } from "../../components/ui/kbd";
import { MenuDivider, MenuItem, MenuSectionHeader, Popover } from "../../components/ui/popover";
import { Switch } from "../../components/ui/switch";

type StatusBucket = "needs_you" | "working" | "idle";

interface HeldRow {
  key: string;
  bucket: StatusBucket;
}

export function SessionDot({ item }: { item: InboxItem }) {
  if (item.isOffline) return null;
  const { status, is_unread } = item.session;
  if (status === "working") {
    return <BreathingDot side={5} className="mr-1" />;
  }
  if (status === "question") {
    return <span className="inline-block w-[6px] h-[6px] rounded-full bg-warning mr-1 shrink-0" aria-label="Question" />;
  }
  if (status === "failed") {
    return (
      <span className="inline-block w-[6px] h-[6px] rounded-full bg-destructive mr-1 shrink-0" aria-label="Failed" />
    );
  }
  if (is_unread) {
    return <span className="inline-block w-[6px] h-[6px] rounded-full bg-primary mr-1 shrink-0" aria-label="Unread" />;
  }
  return null;
}

export function TitleField({
  title,
  onDone,
  className,
}: {
  title: string;
  onDone: (next: string) => void;
  className?: string;
}) {
  const [text, setText] = useState(title);
  const doneRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const finish = (chosen: string) => {
    if (doneRef.current) return;
    doneRef.current = true;
    onDone(chosen);
  };

  return (
    <input
      ref={inputRef}
      type="text"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => finish(text)}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.nativeEvent.isComposing) {
          e.preventDefault();
          finish(text);
        } else if (e.key === "Escape") {
          e.preventDefault();
          finish(title);
        }
      }}
      aria-label="Session name"
      className={cn(
        "w-full h-[24px] px-1 rounded-sm bg-background text-foreground text-[14px] leading-[20px] outline-none border border-foreground/30",
        className,
      )}
    />
  );
}

export function SessionMenuContent({
  item,
  onClose,
  onRequestDelete,
  onCrossModelReview,
  onToast,
}: {
  item: InboxItem;
  onClose: () => void;
  onRequestDelete: (item: InboxItem) => void;
  onCrossModelReview: (item: InboxItem) => void;
  onToast: (title: string, detail?: string, tone?: "default" | "error") => void;
}) {
  const { session } = item;
  const startLabel = session.project && item.project ? `New Session in ${item.project}` : "New Session";
  const rKey = sessionKey(item.host, session.id);

  const run = (fn: () => void) => {
    onClose();
    fn();
  };

  return (
    <>
      {!item.isOffline && (
        <>
          <MenuItem
            title={startLabel}
            onClick={() => run(() => minoStore.getState().startBeside(item.host, session.project ?? null))}
          />
          {session.is_unread ? (
            <MenuItem
              title="Mark as Read"
              onClick={() =>
                run(() => {
                  void bridgeSync().rpc(item.host, "sessions/read", { id: session.id }).catch(() => {});
                })
              }
            />
          ) : (
            <MenuItem
              title="Mark as Unread"
              onClick={() =>
                run(() => {
                  void bridgeSync().rpc(item.host, "sessions/unread", { id: session.id, unread: true }).catch(() => {});
                })
              }
            />
          )}
          <MenuItem
            title={session.is_pinned ? "Unpin" : "Pin to top"}
            onClick={() =>
              run(() => {
                void bridgeSync()
                  .rpc(item.host, "sessions/pin", { id: session.id, pinned: !session.is_pinned })
                  .catch((err) => onToast(String(err), undefined, "error"));
              })
            }
          />
          <MenuItem
            title={session.is_archived ? "Unarchive" : "Archive"}
            onClick={() =>
              run(() => {
                const next = !session.is_archived;
                void bridgeSync()
                  .rpc(item.host, "sessions/archive", { id: session.id, archived: next })
                  .then(() => onToast(next ? `Archived "${session.title}"` : `Restored "${session.title}"`))
                  .catch((err) => onToast(String(err), undefined, "error"));
              })
            }
          />
          <MenuItem title="Review w/ Another Model" onClick={() => run(() => onCrossModelReview(item))} />
          <MenuDivider />
          <MenuItem
            title="Rename"
            onClick={() =>
              run(() => {
                minoStore.getState().setSidebarShown(true);
                minoStore.getState().setRenamingKey(rKey);
              })
            }
          />
        </>
      )}
      <MenuItem
        title="Copy Name"
        onClick={() =>
          run(() => {
            void navigator.clipboard.writeText(session.title);
          })
        }
      />
      <MenuItem
        title="Copy Session ID"
        onClick={() =>
          run(() => {
            void navigator.clipboard.writeText(session.id);
          })
        }
      />
      {!item.isOffline && (
        <>
          <MenuDivider />
          <MenuItem title="Delete" isDestructive onClick={() => run(() => onRequestDelete(item))} />
        </>
      )}
    </>
  );
}

export function Sidebar({
  width,
  settingsOpen,
  onOpenSettings,
  onOpenAddProject,
  onRequestDelete,
  onToast,
  onCrossModelReview,
}: {
  width: number;
  settingsOpen: boolean;
  onOpenSettings: () => void;
  onOpenAddProject: () => void;
  onRequestDelete: (item: InboxItem) => void;
  onToast: (title: string, detail?: string, tone?: "default" | "error") => void;
  onCrossModelReview: (item: InboxItem) => void;
}) {
  const hosts = useMino((s) => s.hosts);
  const route = useMino((s) => s.route);
  const groupBy = useMino((s) => s.groupBy);
  const sortBy = useMino((s) => s.sortBy);
  const showArchived = useMino((s) => s.showArchived);
  const collapsedGroups = useMino((s) => s.collapsedGroups);
  const [held, setHeld] = useState<HeldRow | null>(null);
  const [customizeOpen, setCustomizeOpen] = useState(false);

  const groups = useMemo(() => {
    const sections = buildInbox(hosts, showArchived);
    const flat = sections.flatMap((sec) => sec.items);

    const statusBucketOf = (item: InboxItem): StatusBucket => {
      if (item.isOffline) return "idle";
      if (item.session.status === "working") return "working";
      if (item.session.is_unread || item.session.status === "question" || item.session.status === "failed") {
        return "needs_you";
      }
      return "idle";
    };

    const sortItems = (list: InboxItem[]) => {
      if (groupBy === "status") return list;
      return [...list].sort((a, b) => {
        const pin = Number(Boolean(b.session.is_pinned)) - Number(Boolean(a.session.is_pinned));
        if (pin !== 0) return pin;
        if (sortBy === "name") return a.session.title.localeCompare(b.session.title);
        return b.session.updated_at_ms - a.session.updated_at_ms;
      });
    };

    if (groupBy === "status") {
      const buckets: Record<StatusBucket, InboxItem[]> = { needs_you: [], working: [], idle: [] };
      const archived: InboxItem[] = [];
      for (const item of flat) {
        if (item.session.is_archived) {
          archived.push(item);
          continue;
        }
        let bucket = statusBucketOf(item);
        const key = sessionKey(item.host, item.session.id);
        if (held && bucket === "idle" && held.key === key) {
          bucket = held.bucket;
        }
        buckets[bucket].push(item);
      }
      const order: Array<{ key: string; label: string; items: InboxItem[]; collapsible: boolean }> = [
        { key: "needs_you", label: "Needs you", items: buckets.needs_you, collapsible: true },
        { key: "working", label: "Working", items: buckets.working, collapsible: true },
        { key: "idle", label: "Sessions", items: buckets.idle, collapsible: true },
      ].filter((g) => g.items.length > 0);
      if (showArchived && archived.length > 0) {
        order.push({ key: "archived", label: "Archived", items: archived, collapsible: true });
      }
      return order;
    }

    if (groupBy === "project") {
      const byProj = new Map<string, InboxItem[]>();
      for (const item of flat) {
        const key = item.project ?? "No project";
        const arr = byProj.get(key) ?? [];
        arr.push(item);
        byProj.set(key, arr);
      }
      const out = [...byProj.entries()].map(([key, items]) => ({
        key: `proj:${key}`,
        label: key,
        items: sortItems(items),
        collapsible: true,
      }));
      if (sortBy === "name") out.sort((a, b) => a.label.localeCompare(b.label));
      return out;
    }

    if (groupBy === "host") {
      const byHost = new Map<string, InboxItem[]>();
      for (const item of flat) {
        const arr = byHost.get(item.hostName) ?? [];
        arr.push(item);
        byHost.set(item.hostName, arr);
      }
      const out = [...byHost.entries()].map(([key, items]) => ({
        key: `host:${key}`,
        label: key,
        items: sortItems(items),
        collapsible: true,
      }));
      if (sortBy === "name") out.sort((a, b) => a.label.localeCompare(b.label));
      return out;
    }

    return flat.length > 0 ? [{ key: "flat", label: "Sessions", items: sortItems(flat), collapsible: false }] : [];
  }, [hosts, groupBy, sortBy, showArchived, held]);

  const handleOpenSession = (item: InboxItem) => {
    const bucket: StatusBucket = item.isOffline
      ? "idle"
      : item.session.status === "working"
        ? "working"
        : item.session.is_unread || item.session.status === "question" || item.session.status === "failed"
          ? "needs_you"
          : "idle";
    setHeld({ key: sessionKey(item.host, item.session.id), bucket });
    minoStore.getState().navigate({ kind: "session", host: item.host, sessionId: item.session.id });
    if (item.session.is_unread && !item.isOffline) {
      void bridgeSync().rpc(item.host, "sessions/read", { id: item.session.id }).catch(() => {});
    }
  };

  return (
    <aside
      data-testid="sidebar"
      style={{ width }}
      className="h-full shrink-0 flex flex-col px-2 pt-[2px] pb-2 bg-sidebar text-[14px] leading-[20px]"
    >
      <div className="pb-1 shrink-0">
        <SidebarButton
          icon={<Plus size={14} />}
          label="New Session"
          isCurrent={route.kind === "newSession"}
          testId="btn-new-session"
          onClick={() => minoStore.getState().navigate({ kind: "newSession" })}
        />
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto mino-scroll-none">
        {groups.length === 0 ? (
          <GroupHeader
            title="Sessions"
            isCollapsible={false}
            isCollapsed={false}
            showsActions
            customizeOpen={customizeOpen}
            onCustomizeOpenChange={setCustomizeOpen}
            onOpenAddProject={onOpenAddProject}
            onToggle={() => {}}
          />
        ) : (
          groups.map((group, idx) => {
            const isCollapsed = group.collapsible && Boolean(collapsedGroups[group.key]);
            return (
              <div key={group.key}>
                <GroupHeader
                  title={group.label}
                  isCollapsible={group.collapsible}
                  isCollapsed={isCollapsed}
                  showsActions={idx === 0}
                  customizeOpen={customizeOpen}
                  onCustomizeOpenChange={setCustomizeOpen}
                  onOpenAddProject={onOpenAddProject}
                  onToggle={() => minoStore.getState().toggleGroupCollapsed(group.key)}
                />
                {!isCollapsed && (
                  <div className="flex flex-col gap-[1px]">
                    {group.items.map((item) => (
                      <SessionRow
                        key={sessionKey(item.host, item.session.id)}
                        item={item}
                        isCurrent={
                          route.kind === "session" &&
                          route.host === item.host &&
                          route.sessionId === item.session.id
                        }
                        onOpen={() => handleOpenSession(item)}
                        onRequestDelete={onRequestDelete}
                        onCrossModelReview={onCrossModelReview}
                        onToast={onToast}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="pt-1 shrink-0">
        <SidebarButton
          icon={<Settings size={14} />}
          label="Settings"
          isCurrent={settingsOpen}
          testId="btn-settings"
          onClick={onOpenSettings}
        />
      </div>
    </aside>
  );
}

function SidebarButton({
  icon,
  label,
  isCurrent,
  onClick,
  testId,
}: {
  icon: React.ReactNode;
  label: string;
  isCurrent: boolean;
  onClick: () => void;
  testId?: string;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      className={cn(
        "w-full h-[30px] px-2 rounded-md flex items-center gap-2 text-left transition-colors duration-100 cursor-pointer",
        isCurrent ? "bg-sidebar-accent" : "hover:bg-sidebar-accent/60 active:bg-sidebar-accent",
      )}
    >
      <span
        className={cn(
          "w-[15px] flex items-center justify-center shrink-0",
          isCurrent ? "text-foreground" : "text-muted-foreground",
        )}
      >
        {icon}
      </span>
      <span className="text-foreground truncate">{label}</span>
    </button>
  );
}

function GroupHeader({
  title,
  isCollapsible,
  isCollapsed,
  showsActions,
  customizeOpen,
  onCustomizeOpenChange,
  onOpenAddProject,
  onToggle,
}: {
  title: string;
  isCollapsible: boolean;
  isCollapsed: boolean;
  showsActions: boolean;
  customizeOpen: boolean;
  onCustomizeOpenChange: (open: boolean) => void;
  onOpenAddProject: () => void;
  onToggle: () => void;
}) {
  const groupBy = useMino((s) => s.groupBy);
  const sortBy = useMino((s) => s.sortBy);
  const showArchived = useMino((s) => s.showArchived);

  const groupingOptions: Array<{ value: GroupBy; label: string }> = [
    { value: "status", label: "Status" },
    { value: "project", label: "Project" },
    { value: "host", label: "Host" },
    { value: "none", label: "None" },
  ];
  const sortingOptions: Array<{ value: SortBy; label: string }> = [
    { value: "updated", label: "Updated" },
    { value: "name", label: "Name" },
  ];

  return (
    <div className="group/hdr h-[33px] pt-2 px-2 flex items-center justify-between gap-1">
      <button
        type="button"
        onClick={() => {
          if (isCollapsible) onToggle();
        }}
        className={cn(
          "flex items-center gap-1 min-w-0 text-[12px] leading-[16px] font-medium text-muted-foreground",
          isCollapsible ? "cursor-pointer" : "cursor-default",
        )}
      >
        <span className="truncate">{title}</span>
        {isCollapsible &&
          (isCollapsed ? (
            <ChevronRight size={10} strokeWidth={2.2} className="shrink-0" />
          ) : (
            <ChevronDown
              size={10}
              strokeWidth={2.2}
              className="shrink-0 opacity-0 group-hover/hdr:opacity-100 transition-opacity duration-100"
            />
          ))}
      </button>

      {showsActions && (
        <div
          className={cn(
            "flex items-center gap-[2px] transition-opacity duration-100",
            customizeOpen ? "opacity-100" : "opacity-0 group-hover/hdr:opacity-100",
          )}
        >
          <IconButton label="Add Project (⇧⌘O)" side={22} onClick={onOpenAddProject}>
            <FolderPlus size={12} />
          </IconButton>

          <Popover
            open={customizeOpen}
            onOpenChange={onCustomizeOpenChange}
            align="end"
            trigger={
              <IconButton label="Customize Sidebar" side={22} isActive={customizeOpen}>
                <SlidersHorizontal size={11.5} />
              </IconButton>
            }
          >
            <div className="w-[176px] flex flex-col gap-[1px]">
              <MenuSectionHeader>Group by</MenuSectionHeader>
              {groupingOptions.map((opt) => (
                <MenuItem
                  key={opt.value}
                  title={opt.label}
                  isChecked={groupBy === opt.value}
                  onClick={() => {
                    minoStore.getState().setGroupBy(opt.value);
                    onCustomizeOpenChange(false);
                  }}
                />
              ))}
              <MenuDivider />
              <MenuSectionHeader>Sort by</MenuSectionHeader>
              {sortingOptions.map((opt) => (
                <MenuItem
                  key={opt.value}
                  title={opt.label}
                  disabled={groupBy === "status"}
                  isChecked={sortBy === opt.value}
                  onClick={() => {
                    minoStore.getState().setSortBy(opt.value);
                    onCustomizeOpenChange(false);
                  }}
                />
              ))}
              <MenuDivider />
              <div className="px-[9px] py-1.5 flex items-center justify-between gap-2 text-[13px]">
                <span className="text-foreground">Show Archived</span>
                <Switch
                  checked={showArchived}
                  onCheckedChange={(v) => minoStore.getState().setShowArchived(v)}
                />
              </div>
            </div>
          </Popover>
        </div>
      )}
    </div>
  );
}

function SessionRow({
  item,
  isCurrent,
  onOpen,
  onRequestDelete,
  onCrossModelReview,
  onToast,
}: {
  item: InboxItem;
  isCurrent: boolean;
  onOpen: () => void;
  onRequestDelete: (item: InboxItem) => void;
  onCrossModelReview: (item: InboxItem) => void;
  onToast: (title: string, detail?: string, tone?: "default" | "error") => void;
}) {
  const rKey = sessionKey(item.host, item.session.id);
  const renamingKey = useMino((s) => s.renamingKey);
  const isRenaming = renamingKey === rKey;
  const [menuOpen, setMenuOpen] = useState(false);
  const ctx = useContextMenu();

  const { session } = item;
  const isCalling = session.is_unread || session.status === "question";

  const commitRename = async (nextTitle: string) => {
    minoStore.getState().setRenamingKey(null);
    const trimmed = nextTitle.trim();
    if (!trimmed || trimmed === session.title) return;
    try {
      await bridgeSync().rpc(item.host, "sessions/rename", { id: session.id, title: trimmed });
    } catch (err) {
      onToast(String(err), undefined, "error");
    }
  };

  if (isRenaming) {
    return (
      <div className="h-[30px] px-2 flex items-center">
        <TitleField title={session.title} onDone={(t) => void commitRename(t)} />
      </div>
    );
  }

  return (
    <>
      <div
        data-testid={`session-row-${session.id}`}
        onClick={onOpen}
        onContextMenu={ctx.onContextMenu}
        className={cn(
          "group/row relative h-[30px] px-2 rounded-md flex items-center justify-between gap-2 cursor-pointer transition-colors duration-100",
          isCurrent || menuOpen ? "bg-sidebar-accent" : "hover:bg-sidebar-accent/60 active:bg-sidebar-accent",
          item.isOffline && "opacity-50",
        )}
      >
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          {session.is_pinned && <Pin size={10} className="shrink-0 text-muted-foreground" />}
          <span className={cn("truncate text-[14px] leading-[20px]", (isCurrent || isCalling) && "font-medium")}>
            {session.title}
          </span>
        </div>

        <div className="relative flex items-center justify-end shrink-0 w-[22px] h-[22px]">
          <span className={cn("transition-opacity duration-100", menuOpen ? "opacity-0" : "group-hover/row:opacity-0")}>
            <SessionDot item={item} />
          </span>

          <div
            onClick={(e) => e.stopPropagation()}
            className={cn(
              "absolute inset-0 flex items-center justify-center transition-opacity duration-100",
              menuOpen
                ? "opacity-100"
                : "opacity-0 pointer-events-none group-hover/row:opacity-100 group-hover/row:pointer-events-auto",
            )}
          >
            <Popover
              open={menuOpen}
              onOpenChange={setMenuOpen}
              align="end"
              trigger={
                <IconButton label="Session actions" side={22} isActive={menuOpen}>
                  <MoreHorizontal size={12} />
                </IconButton>
              }
            >
              <div className="w-[188px] flex flex-col gap-[1px]">
                <SessionMenuContent
                  item={item}
                  onClose={() => setMenuOpen(false)}
                  onRequestDelete={onRequestDelete}
                  onCrossModelReview={onCrossModelReview}
                  onToast={onToast}
                />
              </div>
            </Popover>
          </div>
        </div>
      </div>

      <ContextMenuPortal pos={ctx.pos} onClose={ctx.close}>
        <SessionMenuContent
          item={item}
          onClose={ctx.close}
          onRequestDelete={onRequestDelete}
          onCrossModelReview={onCrossModelReview}
          onToast={onToast}
        />
      </ContextMenuPortal>
    </>
  );
}
