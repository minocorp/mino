import { createRoot } from "react-dom/client";

import { ThemeProvider } from "@mino/ui/components/theme-provider";
import { TooltipProvider } from "@mino/ui/components/tooltip";

import { App } from "./app/app";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <ThemeProvider>
    <TooltipProvider>
      <App />
    </TooltipProvider>
  </ThemeProvider>,
);
