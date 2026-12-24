import { cn } from "cn";
import { useMemo, useState } from "react";
import type { InboxItem } from "@mino/client";

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@mino/ui/components/command";
import { Dialog, DialogContent, DialogTitle } from "@mino/ui/components/dialog";
import { openSession, SessionStatus } from "@/entities/session";
import { formatAge } from "@/shared/lib/format";
import { closeOverlay } from "@/shared/model/overlay";
import { useMino } from "@/shared/model/store";
import { buildSearchRows, type PaletteCommand, type SearchRow } from "../model/searchRows";
import { usePaletteCommands } from "../model/usePaletteCommands";

const GROUPS: Array<{ kind: SearchRow["kind"]; heading: string }> = [
  { kind: "session", heading: "Sessions" },
  { kind: "command", heading: "Commands" },
];

function runRow(row: SearchRow): void {
  closeOverlay();
  if (row.kind === "session") openSession(row.item);
  else row.command.run();
}

export function CommandPalette({ isOpen }: { isOpen: boolean }) {
  return (
    <Dialog open={isOpen} onOpenChange={(next) => !next && closeOverlay()}>
      <DialogContent
        data-testid="command-palette"
        showCloseButton={false}
        className="top-[min(--spacing(22),10dvh)] translate-y-0 overflow-hidden p-0 sm:max-w-130"
      >
        <DialogTitle className="sr-only">Search</DialogTitle>
        <Palette />
      </DialogContent>
    </Dialog>
  );
}

function Palette() {
  const hosts = useMino((s) => s.hosts);
  const commands = usePaletteCommands();
  const [query, setQuery] = useState("");
  const rows = useMemo(() => buildSearchRows(hosts, commands, query), [hosts, commands, query]);

  return (
    <Command label="Search" shouldFilter={false} loop>
      <CommandInput
        aria-label="Search sessions and commands"
        placeholder="Search sessions and commands…"
        value={query}
        onValueChange={setQuery}
      />
      <CommandList className="max-h-[min(--spacing(100),calc(85dvh---spacing(14)))]">
        <CommandEmpty>No results for “{query.trim()}”</CommandEmpty>
        {GROUPS.map(({ kind, heading }) => {
          const shown = rows.filter((row) => row.kind === kind);
          if (shown.length === 0) return null;
          return (
            <CommandGroup key={kind} heading={heading}>
              {shown.map((row) => (
                <CommandItem key={row.id} value={row.id} onSelect={() => runRow(row)}>
                  {row.kind === "session" ? <SessionOption item={row.item} /> : <CommandOption command={row.command} />}
                </CommandItem>
              ))}
            </CommandGroup>
          );
        })}
      </CommandList>
    </Command>
  );
}

function SessionOption({ item }: { item: InboxItem }) {
  return (
    <>
      <span className={cn("min-w-0 truncate", item.isOffline && "text-muted-foreground")}>{item.session.title}</span>
      <CommandShortcut className="flex shrink-0 items-center gap-2 tracking-normal">
        {item.project && <span className="max-w-30 truncate">{item.project}</span>}
        <span className="w-7 text-right tabular-nums">{formatAge(item.session.updated_at_ms)}</span>
        <span className="flex size-3.5 items-center justify-center">
          <SessionStatus item={item} />
        </span>
      </CommandShortcut>
    </>
  );
}

function CommandOption({ command: { label, keys } }: { command: PaletteCommand }) {
  return (
    <>
      <span className="min-w-0 truncate">{label}</span>
      {keys && <CommandShortcut>{keys}</CommandShortcut>}
    </>
  );
}
