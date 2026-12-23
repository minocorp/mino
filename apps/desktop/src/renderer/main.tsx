import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "./styles/app.css";
import { TooltipProvider } from "@/components/ui/tooltip";
import { MainWindow } from "@/features/shell/MainWindow";
import { WindowErrorBoundary } from "@/features/shell/WindowErrorBoundary";

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <TooltipProvider>
        <WindowErrorBoundary>
          <MainWindow />
        </WindowErrorBoundary>
      </TooltipProvider>
    </StrictMode>,
  );
}
