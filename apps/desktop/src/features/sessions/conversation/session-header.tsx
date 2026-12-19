import type { ReactNode } from "react";
import { GitBranchIcon } from "lucide-react";

import { NO_PROJECT } from "../list/list";
import type { FoundSession } from "../use-workspace";

type SessionHeaderProps = {
  found: FoundSession;
  leading: ReactNode;
  trailing: ReactNode;
};

export function SessionHeader({ found: { session, host, project }, leading, trailing }: SessionHeaderProps) {
  const branch = session.worktree_branch ?? project?.branch;
  const name = project?.name ?? NO_PROJECT;

  return (
    <header data-tauri-drag-region className="flex h-12 shrink-0 items-center gap-2 px-5 text-sm">
      {leading}
      <h1 className="pointer-events-none min-w-0 truncate font-medium">{session.title}</h1>
      <span className="pointer-events-none max-w-1/4 shrink-0 truncate text-muted-foreground">
        {host.isLocal ? name : `${name} on ${host.name}`}
      </span>
      <span aria-hidden className="pointer-events-none flex-1" />
      {branch && (
        <span className="pointer-events-none flex max-w-1/3 shrink-0 items-center gap-1.5 pl-4 text-muted-foreground">
          <GitBranchIcon className="size-4 shrink-0" />
          <span className="truncate">{branch}</span>
        </span>
      )}
      {trailing}
    </header>
  );
}
