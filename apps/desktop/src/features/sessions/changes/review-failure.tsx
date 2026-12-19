import { XIcon } from "lucide-react";

import { IconButton } from "../icon-button";

type ReviewFailureProps = {
  onClose: () => void;
};

export function ReviewFailure({ onClose }: ReviewFailureProps) {
  return (
    <aside aria-label="Review" className="flex w-127 max-w-1/2 shrink-0 flex-col border-l">
      <header data-tauri-drag-region className="flex h-12 shrink-0 items-center justify-end pr-2.5 pl-4">
        <IconButton label="Close review" onClick={onClose}>
          <XIcon />
        </IconButton>
      </header>
      <p className="px-4 text-sm text-muted-foreground">These changes could not be shown.</p>
    </aside>
  );
}
