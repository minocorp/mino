import { ChevronRightIcon, FolderIcon } from "lucide-react";

import type { Subfolder } from "@mino/client";

type FolderRowProps = {
  folder: Subfolder;
  isAdded: boolean;
  onOpen: () => void;
};

export function FolderRow({ folder, isAdded, onOpen }: FolderRowProps) {
  const tag = isAdded ? "Added" : folder.is_git && "Git";

  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset"
    >
      <FolderIcon className="size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate">{folder.name}</span>
      {tag && <span className="text-xs text-muted-foreground">{tag}</span>}
      <ChevronRightIcon className="size-3.5 shrink-0 text-muted-foreground" />
    </button>
  );
}
