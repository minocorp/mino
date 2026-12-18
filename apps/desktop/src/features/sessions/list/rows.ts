import type { ListGroup, ListItem } from "./list";

export type ListRow =
  | { kind: "group"; key: string; group: ListGroup }
  | { kind: "item"; key: string; item: ListItem };

export const GROUP_PX = 36;
export const ITEM_PX = 50;

export function rowsOf(groups: readonly ListGroup[]): ListRow[] {
  return groups.flatMap((group) => [
    ...(group.name ? [{ kind: "group" as const, key: `group/${group.name}`, group }] : []),
    ...group.items.map((item) => ({ kind: "item" as const, key: `${item.ref.host}/${item.ref.id}`, item })),
  ]);
}

export function highlightAfter(rows: readonly ListRow[], key: string | null, step: number): string | null {
  const items = rows.filter((row) => row.kind === "item");
  if (items.length === 0) {
    return null;
  }
  const at = items.findIndex((row) => row.key === key);
  const next = at === -1 ? 0 : Math.min(Math.max(at + step, 0), items.length - 1);
  return items[next].key;
}

export function heightOf(row: ListRow): number {
  return row.kind === "group" ? GROUP_PX : ITEM_PX;
}
