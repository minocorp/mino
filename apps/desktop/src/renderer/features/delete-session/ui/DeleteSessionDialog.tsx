import { useRef } from "react";
import type { InboxItem } from "@mino/client";

import { closeOverlay } from "@/shared/model/overlay";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { deleteSession } from "../api/deleteSession";

function describeDeletion({ session }: InboxItem): string {
  const { title } = session;
  const isWorking = session.status === "working";
  if (session.worktree_branch) {
    return isWorking
      ? `“${title}” is working in a worktree. Deleting it stops the agent and cleans up the worktree. Uncommitted changes stay on disk.`
      : `This deletes “${title}” and cleans up its worktree. Uncommitted changes stay on disk.`;
  }
  return isWorking
    ? `“${title}” is working. Deleting it stops the agent and removes its history.`
    : `This permanently removes the history of “${title}”.`;
}

export function DeleteSessionDialog({ item }: { item: InboxItem | null }) {
  const shown = useRef(item);
  if (item) shown.current = item;

  const confirm = () => {
    closeOverlay();
    if (item) void deleteSession(item);
  };

  return (
    <ConfirmDialog
      open={item !== null}
      title="Delete Session?"
      message={shown.current ? describeDeletion(shown.current) : ""}
      confirmLabel="Delete"
      onCancel={closeOverlay}
      onConfirm={confirm}
    />
  );
}
