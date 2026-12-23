import { Search, X } from "lucide-react";
import { Fragment, type KeyboardEvent, type RefObject, useEffect, useId, useMemo, useRef, useState } from "react";
import type { InboxItem } from "@mino/client";

import { openSession } from "@/actions/sessions";
import { IconButton } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/kbd";
import { MenuHeading } from "@/components/ui/menu";
import { SessionStatus } from "@/features/session/SessionStatus";
import { cn } from "@/lib/cn";
import { formatAge } from "@/lib/format";
import { closeOverlay } from "@/state/overlay";
import { useMino } from "@/state/store";
import { buildSearchRows, type PaletteCommand, type SearchRow } from "./searchRows";
import { usePaletteCommands } from "./usePaletteCommands";

const HEADINGS: Record<SearchRow["kind"], string> = { session: "Sessions", command: "Commands" };

function runRow(row: SearchRow): void {
  closeOverlay();
  if (row.kind === "session") openSession(row.item);
  else row.command.run();
}

export function CommandPalette({ isOpen }: { isOpen: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <Dialog
      open={isOpen}
      onClose={closeOverlay}
      align="top"
      ariaLabel="Search"
      initialFocus={inputRef}
      testId="command-palette"
      className="max-w-130"
    >
      <Palette inputRef={inputRef} />
    </Dialog>
  );
}

function Palette({ inputRef }: { inputRef: RefObject<HTMLInputElement | null> }) {
  const hosts = useMino((s) => s.hosts);
  const commands = usePaletteCommands();
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const listId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const rows = useMemo(() => buildSearchRows(hosts, commands, query), [hosts, commands, query]);

  const search = (next: string) => {
    setQuery(next);
    setIndex(0);
  };

  const move = (delta: number) => {
    if (rows.length > 0) setIndex((index + delta + rows.length) % rows.length);
  };

  useEffect(() => {
    listRef.current?.querySelector('[data-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [index]);

  const optionId = (position: number) => `${listId}-${position}`;

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown") move(1);
    else if (event.key === "ArrowUp") move(-1);
    else if (event.key === "Enter" && rows[index]) runRow(rows[index]);
    else return;
    event.preventDefault();
  };

  return (
    <>
      <div className="flex h-11 items-center gap-2.5 border-b border-border px-3.5">
        <Search className="size-4 shrink-0 text-muted-foreground" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded
          aria-controls={listId}
          aria-activedescendant={rows[index] && optionId(index)}
          aria-label="Search sessions and commands"
          value={query}
          onChange={(event) => search(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Search sessions and commands…"
          className="min-w-0 flex-1 bg-transparent text-body outline-none"
        />
        {query ? (
          <IconButton label="Clear search" size="sm" onClick={() => search("")}>
            <X />
          </IconButton>
        ) : (
          <Kbd keys="Esc" />
        )}
      </div>
      <div
        ref={listRef}
        id={listId}
        role="listbox"
        aria-label="Results"
        className="flex max-h-100 scroll-py-1.5 flex-col overflow-y-auto p-1.5"
      >
        {rows.map((row, position) => (
          <Fragment key={row.id}>
            {row.kind !== rows[position - 1]?.kind && <MenuHeading>{HEADINGS[row.kind]}</MenuHeading>}
            <button
              type="button"
              role="option"
              id={optionId(position)}
              tabIndex={-1}
              aria-selected={position === index}
              data-selected={position === index}
              onMouseMove={() => setIndex(position)}
              onClick={() => runRow(row)}
              className="row h-8 w-full shrink-0 gap-2 px-2"
            >
              {row.kind === "session" ? <SessionOption item={row.item} /> : <CommandOption command={row.command} />}
            </button>
          </Fragment>
        ))}
        {rows.length === 0 && <p className="py-8 text-center text-muted-foreground">No results for “{query.trim()}”</p>}
      </div>
    </>
  );
}

function SessionOption({ item }: { item: InboxItem }) {
  return (
    <>
      <span className={cn("min-w-0 flex-1 truncate", item.isOffline && "text-muted-foreground")}>
        {item.session.title}
      </span>
      {item.project && <span className="max-w-30 truncate text-label text-muted-foreground">{item.project}</span>}
      <span className="w-7 shrink-0 text-right text-label text-muted-foreground tabular-nums">
        {formatAge(item.session.updated_at_ms)}
      </span>
      <span className="flex size-3.5 shrink-0 items-center justify-center">
        <SessionStatus item={item} />
      </span>
    </>
  );
}

function CommandOption({ command: { label, keys } }: { command: PaletteCommand }) {
  return (
    <>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {keys && <Kbd keys={keys} />}
    </>
  );
}
