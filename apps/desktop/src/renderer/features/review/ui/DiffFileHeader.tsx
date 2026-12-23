import { cn } from "cn";
import { ChevronRight, ExternalLink } from "lucide-react";
import type { InboxItem } from "@mino/client";

import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from "@mino/ui/components/context-menu";
import { DropdownMenuItem } from "@mino/ui/components/dropdown-menu";
import { bridgeSync } from "@/shared/api/bridge";
import { EDITOR_NAMES } from "@/shared/config/editors";
import { copyText } from "@/shared/lib/clipboard";
import type { ParsedFileDiff } from "@/shared/lib/render/types";
import { showError } from "@/shared/lib/toast";
import { minoStore, useMino } from "@/shared/model/store";
import { FilePath } from "@/shared/ui/FilePath";
import { IconButton } from "@/shared/ui/IconButton";
import { LineCounts } from "@/shared/ui/LineCounts";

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
      <DropdownMenuItem onClick={() => copyText(file.path)}>Copy Path</DropdownMenuItem>
      {open && <DropdownMenuItem onClick={open}>{openLabel}</DropdownMenuItem>}
    </>
  );

  return (
    <ContextMenu>
      <ContextMenuTrigger
        render={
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
                <IconButton label={openLabel} size="icon-xs" onClick={open}>
                  <ExternalLink />
                </IconButton>
              )}
            </div>
          </div>
        }
      />
      <ContextMenuContent className="w-49">{items}</ContextMenuContent>
    </ContextMenu>
  );
}
