import { Spinner } from "@mino/ui/components/spinner";

import { ageOf } from "../format";

import type { Grouping, ListItem } from "./list";

type SessionBadgeProps = {
  item: ListItem;
  grouping: Grouping;
  now: number;
};

export function SessionBadge({ item: { session, host }, grouping, now }: SessionBadgeProps) {
  if (host.isOffline && grouping !== "host") {
    return <span className="shrink-0 text-xs text-muted-foreground">Offline</span>;
  }
  if (!host.isOffline && session.status === "working") {
    return (
      <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground tabular-nums">
        <Spinner aria-label="Working" className="size-3" />
        {ageOf(session.working_since_ms ?? now, now)}
      </span>
    );
  }
  if (!host.isOffline && session.status === "question") {
    return <span className="shrink-0 text-xs font-medium text-warning">Question</span>;
  }
  if (!host.isOffline && session.status === "failed") {
    return <span className="shrink-0 text-xs font-medium text-destructive">Failed</span>;
  }
  if (!host.isOffline && session.is_unread) {
    return <span role="img" aria-label="Finished, not read yet" className="size-2 shrink-0 rounded-full bg-primary" />;
  }
  return (
    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{ageOf(session.updated_at_ms, now)}</span>
  );
}
