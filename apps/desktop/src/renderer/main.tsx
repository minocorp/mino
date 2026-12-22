import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "./styles/app.css";
import { MainWindow } from "./features/shell/MainWindow";

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <MainWindow />
    </StrictMode>,
  );
}
