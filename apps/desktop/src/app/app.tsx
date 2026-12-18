import { useEffect, useState } from "react";

import { SidebarInset, SidebarProvider } from "@mino/ui/components/sidebar";

import { AddProjectDialog, SessionsProvider } from "../features/sessions";

import { hosts } from "./hosts";
import { saveView, savedView } from "./saved-view";
import { Screen } from "./screen";
import { ShortcutsDialog } from "./shortcuts-dialog";
import { Sidebar } from "./sidebar";
import { system } from "./system";
import { useAttention } from "./use-attention";
import { useShortcuts } from "./use-shortcuts";
import { useWindowLinks } from "./use-window-links";
import type { View } from "./view";

export function App() {
  const [view, setView] = useState<View>(savedView);
  const [isAddingProject, setIsAddingProject] = useState(false);
  const [isShowingShortcuts, setIsShowingShortcuts] = useState(false);
  useWindowLinks();
  useShortcuts(setView, () => setIsShowingShortcuts(true));
  useAttention(view, (session) => setView({ kind: "session", session }));

  useEffect(() => saveView(view), [view]);

  const startInProject = () => {
    setIsAddingProject(false);
    setView({ kind: "new" });
  };

  return (
    <SessionsProvider hosts={hosts} system={system}>
      <SidebarProvider className="h-svh bg-sidebar select-none">
        <Sidebar view={view} onView={setView} onAddProject={() => setIsAddingProject(true)} />
        <SidebarInset className="min-w-0 overflow-hidden">
          <Screen
            view={view}
            onView={setView}
            onAddProject={() => setIsAddingProject(true)}
            onShowShortcuts={() => setIsShowingShortcuts(true)}
          />
        </SidebarInset>
      </SidebarProvider>
      <AddProjectDialog
        isOpen={isAddingProject}
        onClose={() => setIsAddingProject(false)}
        onAdded={startInProject}
      />
      <ShortcutsDialog isOpen={isShowingShortcuts} onOpenChange={setIsShowingShortcuts} />
    </SessionsProvider>
  );
}
