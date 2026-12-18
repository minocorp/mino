import type { ReactNode } from "react";

import { Button } from "@mino/ui/components/button";

type ScreenFailureProps = {
  leading: ReactNode;
  onRetry: () => void;
};

export function ScreenFailure({ leading, onRetry }: ScreenFailureProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header data-tauri-drag-region className="flex h-12 shrink-0 items-center gap-2 px-5">
        {leading}
      </header>
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-sm text-muted-foreground">This screen could not be shown.</p>
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      </div>
    </div>
  );
}
