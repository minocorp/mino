import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "./styles/app.css";
import { TooltipProvider } from "@/components/ui/tooltip";
import { MainWindow } from "@/features/shell/MainWindow";

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <TooltipProvider>
        <MainWindow />
      </TooltipProvider>
    </StrictMode>,
  );
}
