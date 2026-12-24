import { cn } from "cn";
import { Folder, FolderOpen, MoreHorizontal, Plus } from "lucide-react";
import { urgentDotOf } from "@mino/client";

import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@mino/ui/components/dropdown-menu";
import { StatusMark } from "@/entities/session";
import { fileFolder } from "@/shared/lib/path";
import { minoStore } from "@/shared/model/store";
import { IconButton } from "@/shared/ui/IconButton";
import type { ProjectGroup } from "../model/groupSessions";
import { ProjectMenuItems } from "./ProjectMenuItems";

export function ProjectRow({
  group,
  isCollapsed,
  isMenuOpen,
}: {
  group: ProjectGroup;
  isCollapsed: boolean;
  isMenuOpen: boolean;
}) {
  const { label, path, place } = group;
  const tone = isCollapsed ? urgentDotOf(group.items) : null;
  const FolderIcon = isCollapsed ? Folder : FolderOpen;

  return (
    <div
      data-group-key={group.key}
      data-popup-open={isMenuOpen || undefined}
      className="row group/project relative h-8 shrink-0 pr-1 has-[[data-popup-open]]:bg-state-hover"
    >
      <button
        type="button"
        aria-expanded={!isCollapsed}
        title={path ?? label}
        onClick={() => minoStore.getState().toggleGroupCollapsed(group.key)}
        className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-md pr-2 pl-2 text-left -outline-offset-2"
      >
        <FolderIcon className="size-4 shrink-0 text-muted-foreground" />
        <span className={cn("truncate font-medium", path && "max-w-3/5 shrink-0")}>{label}</span>
        {path && (
          <span dir="rtl" className="min-w-0 truncate text-left text-xs text-muted-foreground">
            <bdi>{fileFolder(path)}</bdi>
          </span>
        )}
      </button>
      {tone && (
        <span className="pointer-events-none absolute right-1 flex size-6 items-center justify-center transition-opacity group-hover/project:opacity-0 group-has-[[data-popup-open],[data-actions]:focus-within]/project:opacity-0">
          <StatusMark tone={tone} />
        </span>
      )}
      <div
        data-actions
        className="flex shrink-0 items-center opacity-0 transition-opacity group-hover/project:opacity-100 focus-within:opacity-100 has-[[data-popup-open]]:opacity-100"
      >
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <IconButton label="Project actions" size="icon-xs">
                <MoreHorizontal />
              </IconButton>
            }
          />
          <DropdownMenuContent align="end" className="w-49">
            <ProjectMenuItems group={group} />
          </DropdownMenuContent>
        </DropdownMenu>
        {place && (
          <IconButton
            label={place.project ? `New Session in ${label}` : "New Session"}
            size="icon-xs"
            onClick={() => minoStore.getState().startBeside(place.host, place.project)}
          >
            <Plus />
          </IconButton>
        )}
      </div>
    </div>
  );
}
