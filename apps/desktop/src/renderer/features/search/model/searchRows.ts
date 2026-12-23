import { buildInbox, type InboxItem, type KnownHost } from "@mino/client";

import { keyOf } from "@/entities/session";

const MAX_SESSIONS = 14;

export interface PaletteCommand {
  label: string;
  keys?: string;
  run: () => void;
}

export type SearchRow =
  { id: string; kind: "session"; item: InboxItem } | { id: string; kind: "command"; command: PaletteCommand };

export function buildSearchRows(hosts: KnownHost[], commands: PaletteCommand[], query: string): SearchRow[] {
  const wanted = query.trim().toLowerCase();
  const matches = (...texts: string[]) => texts.join(" ").toLowerCase().includes(wanted);

  const sessions = buildInbox(hosts, true)
    .flatMap((section) => section.items)
    .filter((item) => matches(item.session.title, item.project ?? "No project", item.hostName))
    .slice(0, MAX_SESSIONS)
    .map((item): SearchRow => ({ id: keyOf(item), kind: "session", item }));

  return [
    ...sessions,
    ...commands
      .filter((command) => matches(command.label))
      .map((command): SearchRow => ({ id: command.label, kind: "command", command })),
  ];
}
