import type { ReactNode } from "react";

export function PanelNote({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center px-6 text-center text-muted-foreground">
      {children}
    </div>
  );
}
