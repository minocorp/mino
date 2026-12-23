import { ChevronRight, ExternalLink } from "lucide-react";
import type { InboxItem } from "@mino/client";

import { bridgeSync } from "@/client/bridge";
import { FilePath } from "@/components/FilePath";
import { LineCounts } from "@/components/LineCounts";
import { IconButton } from "@/components/ui/button";
import { ContextMenu, MenuItem } from "@/components/ui/menu";
import { copyText } from "@/lib/clipboard";
import { cn } from "@/lib/cn";
import { EDITOR_NAMES } from "@/lib/editors";
import { minoStore, useMino } from "@/state/store";
import { showError } from "@/state/toasts";
import type { ParsedFileDiff } from "@/worker/types";

function localPathOf({ host, session }: InboxItem, path: string): string | null {
  const knownHost = minoStore.getState().hosts.find((candidate) => candidate.id === host);
  const project = knownHost?.projects.find((candidate) => candidate.id === session.project);
  return knownHost?.isLocal && project && !session.worktree_branch ? `${project.path}/${path}` : null;
}

export function DiffFileHeader({
  item,
  file,
  isOpen,
  onToggle,
}: {
  item: InboxItem;
  file: ParsedFileDiff;
  isOpen: boolean;
  onToggle: () => void;
}) {
  const editor = useMino((s) => s.externalEditor);
  const localPath = localPathOf(item, file.path);
  const openLabel = `Open in ${EDITOR_NAMES[editor]}`;
  const open = localPath ? () => void bridgeSync().openInEditor(editor, localPath).catch(showError) : undefined;

  const items = (
    <>
      <MenuItem title="Copy Path" onClick={() => copyText(file.path)} />
      {open && <MenuItem title={openLabel} onClick={open} />}
    </>
  );

  return (
    <ContextMenu items={items}>
      <div className="group/file sticky left-0 flex h-9 w-[100cqw] items-center border-b border-border bg-background">
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={onToggle}
          className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-2 pr-3 pl-3 text-left -outline-offset-2 transition-colors hover:bg-state-hover"
        >
          <ChevronRight
            className={cn("size-3 shrink-0 text-subtle-foreground transition-transform", isOpen && "rotate-90")}
          />
          <FilePath path={file.path} />
          <LineCounts
            added={file.added}
            removed={file.removed}
            className={cn(
              open && "group-hover/file:invisible group-has-[[data-actions]:focus-within]/file:invisible",
            )}
          />
        </button>
        <div
          data-actions
          className="absolute right-2 flex items-center gap-0.5 opacity-0 transition-opacity group-hover/file:opacity-100 focus-within:opacity-100"
        >
          {open && (
            <IconButton label={openLabel} size="sm" onClick={open}>
              <ExternalLink />
            </IconButton>
          )}
        </div>
      </div>
    </ContextMenu>
  );
}
