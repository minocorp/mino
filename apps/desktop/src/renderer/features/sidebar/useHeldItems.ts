import { useCallback, useRef, useState } from "react";
import type { InboxItem } from "@mino/client";

import { keyOf } from "@/actions/sessions";
import { useMino } from "@/state/store";
import { type HeldItem, shownAttention } from "./groupSessions";

const DOUBLE_CLICK_MS = 500;

export function useHeldItems(items: InboxItem[]): { held: HeldItem[]; hold: (item: InboxItem) => void } {
  const renamingKey = useMino((s) => s.renamingKey);
  const [opened, setOpened] = useState<HeldItem[]>([]);
  const [renaming, setRenaming] = useState<HeldItem | null>(null);
  const settling = useRef<number | undefined>(undefined);

  const renamed = items.find((item) => keyOf(item) === renamingKey);
  if ((renaming?.key ?? null) !== (renamed ? keyOf(renamed) : null)) {
    setRenaming(renamed ? { key: keyOf(renamed), attention: shownAttention(renamed, opened), isRenaming: true } : null);
  }

  const hold = useCallback((item: InboxItem) => {
    const key = keyOf(item);
    setOpened((current) => [
      { key, attention: shownAttention(item, current) },
      ...current.filter((each) => each.key !== key),
    ]);
    window.clearTimeout(settling.current);
    settling.current = window.setTimeout(
      () => setOpened((current) => current.filter((each) => each.key === key)),
      DOUBLE_CLICK_MS,
    );
  }, []);

  return { held: renaming ? [renaming, ...opened] : opened, hold };
}
