import type { OutlineRow, TurnOutline } from "@mino/client";
import type { Delay, EndedTask, FileChange, Step } from "@mino/proto";

export type TranscriptItem = { id: string; turnId: number; gap: number } & (
  | { kind: "row"; row: OutlineRow; replyText?: string }
  | { kind: "changes"; changes: FileChange[] }
  | { kind: "woken"; by: EndedTask }
  | { kind: "live"; step: Step | null; delay: Delay | null; sinceMs: number }
  | { kind: "waiting"; text: string }
  | { kind: "failed"; message: string }
  | { kind: "stopped" }
  | { kind: "archive" }
);

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type Draft = DistributiveOmit<TranscriptItem, "turnId" | "gap">;

const GAP = 16;
const GAP_WITH_ACTIONS = 28;
const TURN_GAP = 36;

function rowId(row: OutlineRow): string {
  return row.kind === "message" ? `message-${row.message.id}` : `${row.kind}-${row.id}`;
}

function gapAfter(item: Draft): number {
  if (item.kind !== "row") return GAP;
  return item.row.kind === "message" || item.replyText ? GAP_WITH_ACTIONS : GAP;
}

interface Live {
  sinceMs: number;
  delay: Delay | null;
}

function draftTurn(turn: TurnOutline, live: Live | null): Draft[] {
  const replies = turn.rows.filter((row) => row.kind === "text");
  const lastReply = turn.ending && replies.at(-1);
  const replyText = replies.map((row) => row.text).join("\n\n");

  const drafts: Draft[] = turn.wokenBy ? [{ id: "woken", kind: "woken", by: turn.wokenBy }] : [];
  for (const row of turn.rows) {
    drafts.push({ id: rowId(row), kind: "row", row, replyText: row === lastReply ? replyText : undefined });
  }
  if (turn.showsStopped) drafts.push({ id: "stopped", kind: "stopped" });
  if (turn.ending?.kind === "failed") drafts.push({ id: "failed", kind: "failed", message: turn.ending.message });
  if (turn.changes.length > 0) drafts.push({ id: "changes", kind: "changes", changes: turn.changes });
  if (live) drafts.push({ id: "live", kind: "live", step: turn.running?.step ?? null, ...live });
  for (const { id, draft } of turn.waiting) drafts.push({ id: `waiting-${id}`, kind: "waiting", text: draft.text });
  return drafts;
}

export function buildTranscriptItems(
  turns: TurnOutline[],
  {
    isWorking,
    workingSinceMs,
    delay = null,
    offersArchive = false,
  }: { isWorking: boolean; workingSinceMs?: number | null; delay?: Delay | null; offersArchive?: boolean },
): TranscriptItem[] {
  return turns.flatMap((turn, index) => {
    const isLast = index === turns.length - 1;
    const isLive = isWorking && isLast;
    const drafts = draftTurn(turn, isLive ? { sinceMs: workingSinceMs ?? turn.startedAtMs, delay } : null);
    if (offersArchive && isLast) drafts.push({ id: "archive", kind: "archive" });
    return drafts.map((draft, position) => ({
      ...draft,
      id: `${turn.id}:${draft.id}`,
      turnId: turn.id,
      gap: position === drafts.length - 1 ? TURN_GAP : gapAfter(draft),
    }));
  });
}

export function countChangedFiles(turns: TurnOutline[], fromTurn: number): number {
  const changes = turns.filter((turn) => turn.id >= fromTurn).flatMap((turn) => turn.changes);
  return new Set(changes.map((change) => change.path)).size;
}
