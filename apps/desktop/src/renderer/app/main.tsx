import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "./styles/app.css";
import { TooltipProvider } from "@mino/ui/components/tooltip";
import { persistAttachments } from "@/entities/draft";
import { registerCommands } from "@/shared/model/commands";
import { ToastRoot } from "@/shared/ui/ToastStack";
import { COMMANDS } from "./model/commands";
import { MainWindow } from "./ui/MainWindow";
import { WindowErrorBoundary } from "./ui/WindowErrorBoundary";

registerCommands(COMMANDS);
window.addEventListener("storage", persistAttachments(window.localStorage));

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <TooltipProvider delay={500}>
        <ToastRoot>
          <WindowErrorBoundary>
            <MainWindow />
          </WindowErrorBoundary>
        </ToastRoot>
      </TooltipProvider>
    </StrictMode>,
  );
}
