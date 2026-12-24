import { cn } from "cn";
import { ChevronRight, ExternalLink } from "lucide-react";
import type { InboxItem } from "@mino/client";

import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from "@mino/ui/components/context-menu";
import { DropdownMenuItem } from "@mino/ui/components/dropdown-menu";
import { canOpenInEditor, canViewFiles, openInEditor, viewFile } from "@/entities/session";
import { EDITOR_NAMES } from "@/shared/config/editors";
import { copyText } from "@/shared/lib/clipboard";
import type { ParsedFileDiff } from "@/shared/lib/render/types";
import { useMino } from "@/shared/model/store";
import { FilePath } from "@/shared/ui/FilePath";
import { IconButton } from "@/shared/ui/IconButton";
import { LineCounts } from "@/shared/ui/LineCounts";

export const FILE_HEADER_HEIGHT = 40;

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
  const openLabel = `Open in ${EDITOR_NAMES[editor]}`;
  const open = canOpenInEditor(item) ? () => void openInEditor(item, file.path) : undefined;

  const items = (
    <>
      {canViewFiles(item) && <DropdownMenuItem onClick={() => viewFile(file.path)}>View File</DropdownMenuItem>}
      <DropdownMenuItem onClick={() => copyText(file.path)}>Copy Path</DropdownMenuItem>
      {open && <DropdownMenuItem onClick={open}>{openLabel}</DropdownMenuItem>}
    </>
  );

  return (
    <ContextMenu>
      <ContextMenuTrigger
        render={
          <div
            className="group/file sticky left-0 flex w-[100cqw] items-center border-b border-background bg-card"
            style={{ height: FILE_HEADER_HEIGHT }}
          >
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
