import { Component, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/errors";

export class WindowErrorBoundary extends Component<{ children: ReactNode }, { error: unknown }> {
  override state = { error: null as unknown };

  static getDerivedStateFromError(error: unknown) {
    return { error: error ?? "Unknown error" };
  }

  override render() {
    const { error } = this.state;
    if (error === null) return this.props.children;
    return (
      <div role="alert" className="app-drag flex size-full flex-col items-center justify-center gap-3 bg-background">
        <div className="text-title font-semibold">This window ran into a problem</div>
        <div className="app-no-drag max-w-110 text-center text-muted-foreground select-text">{errorMessage(error)}</div>
        <Button variant="primary" className="app-no-drag" onClick={() => window.location.reload()}>
          Reload
        </Button>
      </div>
    );
  }
}
