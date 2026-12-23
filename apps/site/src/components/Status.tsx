import type { FileChange } from "@mino/proto";

import type { Tone } from "@/demo/model";

import css from "./Status.module.css";

const LABELS: Record<Tone, string> = { question: "Question", unread: "Unread", working: "Working", calm: "" };

export function StatusMark({ tone }: { tone: Tone }) {
  if (tone === "calm") return null;
  return <span class={css.mark} data-tone={tone} role="img" aria-label={LABELS[tone]} />;
}

export function LineCounts({ files }: { files: Pick<FileChange, "added" | "removed">[] }) {
  const added = files.reduce((sum, file) => sum + file.added, 0);
  const removed = files.reduce((sum, file) => sum + file.removed, 0);
  if (added + removed === 0) return null;
  return (
    <span class={css.counts}>
      {added > 0 && <span class={css.added}>+{added}</span>}
      {removed > 0 && <span class={css.removed}>−{removed}</span>}
    </span>
  );
}
