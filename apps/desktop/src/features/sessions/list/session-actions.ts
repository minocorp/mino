import type { MenuAction } from "@mino/ui/components/action-menu";

import type { ListItem } from "./list";

export type SessionCommands = {
  startBeside: (item: ListItem) => void;
  markRead: (item: ListItem) => void;
  rename: (item: ListItem) => void;
  remove: (item: ListItem) => void;
};

export function sessionActions(item: ListItem, commands: SessionCommands): MenuAction[][] {
  if (item.host.isOffline) {
    return [];
  }
  const start = {
    label: item.session.project ? `New session in ${item.project}` : "New session",
    run: () => commands.startBeside(item),
  };
  const read = { label: "Mark as read", run: () => commands.markRead(item) };
  return [
    item.session.is_unread ? [start, read] : [start],
    [
      { label: "Rename", run: () => commands.rename(item) },
      { label: "Delete", isDestructive: true, run: () => commands.remove(item) },
    ],
  ];
}
