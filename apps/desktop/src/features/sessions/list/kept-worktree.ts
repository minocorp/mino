import { LOCAL_HOST, type Deleted } from "@mino/client";
import { toast } from "@mino/ui/components/toast";

import type { Workspace } from "../workspace";

export function noteKeptWorktree(workspace: Workspace, host: string, { kept_worktree: path }: Deleted): void {
  if (!path) {
    return;
  }
  if (host !== LOCAL_HOST) {
    toast.add({ title: "Kept the session's worktree", description: `It has unsaved work, at ${path}` });
    return;
  }
  toast.add({
    title: "Kept the session's worktree",
    description: "It has work that is not on any other branch yet.",
    actionProps: { children: "Show", onClick: () => void workspace.system.reveal(path) },
  });
}
