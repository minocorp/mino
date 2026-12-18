import { createRoot } from "react-dom/client";

import { ActionMenu } from "@mino/ui/components/action-menu";
import { ErrorBoundary } from "@mino/ui/components/error-boundary";
import { ThemeProvider } from "@mino/ui/components/theme-provider";
import { Toaster } from "@mino/ui/components/toast";
import { TooltipProvider } from "@mino/ui/components/tooltip";

import { App } from "./app/app";
import { CrashScreen } from "./app/crash-screen";
import { reportError, watchErrors } from "./app/report-error";
import "./styles.css";

watchErrors();

createRoot(document.getElementById("root")!, {
  onCaughtError: reportError,
  onUncaughtError: reportError,
}).render(
  <ThemeProvider>
    <ErrorBoundary fallback={() => <CrashScreen />}>
      <TooltipProvider>
        <ActionMenu className="contents">
          <Toaster>
            <App />
          </Toaster>
        </ActionMenu>
      </TooltipProvider>
    </ErrorBoundary>
  </ThemeProvider>,
);
