import { Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { buildInbox, type InboxItem } from "@mino/client";

import { bridgeSync } from "../../client/bridge";
import { cn, formatAge } from "../../lib/utils";
import { minoStore, useMino } from "../../state/useStore";
import { IconButton } from "../../components/ui/button";
import { ModalOverlay } from "../../components/ui/dialog";
import { Kbd } from "../../components/ui/kbd";
import { SessionDot } from "../sidebar/Sidebar";

type SearchRow =
  | { id: string; kind: "session"; item: InboxItem }
  | { id: string; kind: "command"; label: string; keys?: string; run: () => void };

export function CommandPalette({
  open,
  onClose,
  onOpenSettings,
  onOpenAddProject,
}: {
  open: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
  onOpenAddProject: () => void;
}) {
  const hosts = useMino((s) => s.hosts);
  const diffMode = useMino((s) => s.diffMode);
  const theme = useMino((s) => s.theme);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const rows = useMemo<SearchRow[]>(() => {
    const q = query.trim().toLowerCase();
    const allSessions = buildInbox(hosts, true).flatMap((sec) => sec.items);
    const matchedSessions: SearchRow[] = allSessions
      .filter((item) => {
        if (!q) return true;
        const haystack = `${item.session.title} ${item.project ?? "No project"} ${item.hostName}`.toLowerCase();
        return haystack.includes(q);
      })
      .map((item) => ({ id: `s:${item.host}:${item.session.id}`, kind: "session", item }));

    const commands: Array<Extract<SearchRow, { kind: "command" }>> = [
      {
        id: "cmd:new",
        kind: "command",
        label: "New Session",
        keys: "⌘N",
        run: () => {
          minoStore.getState().navigate({ kind: "newSession" });
          onClose();
        },
      },
      {
        id: "cmd:project",
        kind: "command",
        label: "Add Project…",
        keys: "⇧⌘O",
        run: () => {
          onClose();
          onOpenAddProject();
        },
      },
      {
        id: "cmd:diff",
        kind: "command",
        label: `Switch Diff to ${diffMode === "unified" ? "Split" : "Unified"} View`,
        run: () => {
          minoStore.getState().setDiffMode(diffMode === "unified" ? "split" : "unified");
          minoStore.getState().setActivePanelTab("review");
          onClose();
        },
      },
      {
        id: "cmd:theme",
        kind: "command",
        label: `Switch Theme to ${theme === "dark" ? "Light" : "Dark"}`,
        run: () => {
          minoStore.getState().setTheme(theme === "dark" ? "light" : "dark");
          onClose();
        },
      },
      {
        id: "cmd:settings",
        kind: "command",
        label: "Settings…",
        keys: "⌘,",
        run: () => {
          onClose();
          onOpenSettings();
        },
      },
      {
        id: "cmd:window",
        kind: "command",
        label: "New Window",
        keys: "⇧⌘N",
        run: () => {
          onClose();
          void bridgeSync().newWindow();
        },
      },
    ];

    const matchedCommands = q ? commands.filter((c) => c.label.toLowerCase().includes(q)) : commands;
    return [...matchedSessions, ...matchedCommands].slice(0, 20);
  }, [hosts, query, diffMode, theme, onClose, onOpenAddProject, onOpenSettings]);

  const pickRow = (row: SearchRow) => {
    if (row.kind === "session") {
      onClose();
      minoStore.getState().navigate({ kind: "session", host: row.item.host, sessionId: row.item.session.id });
    } else {
      row.run();
    }
  };

  return (
    <ModalOverlay open={open} onClose={onClose} align="top" scrimClass="bg-black/38" testId="command-palette">
      <div className="w-full max-w-[480px] rounded-[10px] overflow-hidden bg-popover border border-border shadow-[0_10px_24px_rgba(0,0,0,0.28)]">
        <div className="h-[42px] px-3 flex items-center gap-2 border-b border-border">
          <Search size={14} className="text-muted-foreground shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setIndex((i) => (rows.length ? (i + 1) % rows.length : 0));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setIndex((i) => (rows.length ? (i - 1 + rows.length) % rows.length : 0));
              } else if (e.key === "Enter" && rows[index]) {
                e.preventDefault();
                pickRow(rows[index]);
              }
            }}
            placeholder="Search sessions…"
            className="flex-1 bg-transparent outline-none text-[14px] text-foreground placeholder:text-muted-foreground"
          />
          {query ? (
            <IconButton label="Clear search" side={20} onClick={() => setQuery("")}>
              <X size={11} />
            </IconButton>
          ) : (
            <Kbd keys="ESC" />
          )}
        </div>

        <div className="p-2 max-h-[300px] overflow-y-auto mino-scroll flex flex-col gap-[2px]">
          {rows.length === 0 ? (
            <div className="px-2 py-3 text-[14px] text-muted-foreground">No matching sessions.</div>
          ) : (
            rows.map((row, i) => {
              const active = i === index;
              if (row.kind === "session") {
                const { item } = row;
                return (
                  <button
                    key={row.id}
                    type="button"
                    onMouseEnter={() => setIndex(i)}
                    onClick={() => pickRow(row)}
                    className={cn(
                      "w-full h-[32px] px-2 rounded-md flex items-center gap-2 text-left transition-colors duration-100 cursor-pointer",
                      active ? "bg-accent" : "hover:bg-accent/60",
                      item.isOffline && "opacity-50",
                    )}
                  >
                    <span className="truncate flex-1 text-foreground">{item.session.title}</span>
                    {item.project && (
                      <span className="text-[12px] text-muted-foreground truncate max-w-[120px]">{item.project}</span>
                    )}
                    <span className="text-[12px] text-muted-foreground mino-mono shrink-0">
                      {formatAge(item.session.updated_at_ms)}
                    </span>
                    <SessionDot item={item} />
                  </button>
                );
              }
              return (
                <button
                  key={row.id}
                  type="button"
                  onMouseEnter={() => setIndex(i)}
                  onClick={() => pickRow(row)}
                  className={cn(
                    "w-full h-[32px] px-2 rounded-md flex items-center justify-between gap-2 text-left transition-colors duration-100 cursor-pointer",
                    active ? "bg-accent" : "hover:bg-accent/60",
                  )}
                >
                  <span className="truncate text-foreground">{row.label}</span>
                  {row.keys && <Kbd keys={row.keys} />}
                </button>
              );
            })
          )}
        </div>
      </div>
    </ModalOverlay>
  );
}
