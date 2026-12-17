import { createRoot } from "react-dom/client";

import { ActionMenu } from "@mino/ui/components/action-menu";
import { ThemeProvider } from "@mino/ui/components/theme-provider";
import { Toaster } from "@mino/ui/components/toast";
import { TooltipProvider } from "@mino/ui/components/tooltip";

import { App } from "./app/app";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <ThemeProvider>
    <TooltipProvider>
      <ActionMenu className="contents">
        <Toaster>
          <App />
        </Toaster>
      </ActionMenu>
    </TooltipProvider>
  </ThemeProvider>,
);
