import { useState } from "react";

import { SidebarInset, SidebarProvider } from "@mino/ui/components/sidebar";

import { AddProjectDialog, SessionsProvider } from "../features/sessions";

import { hosts } from "./hosts";
import { Screen } from "./screen";
import { Sidebar } from "./sidebar";
import { useWindowLinks } from "./use-window-links";
import type { View } from "./view";

export function App() {
  const [view, setView] = useState<View>({ kind: "new" });
  const [isAddingProject, setIsAddingProject] = useState(false);
  useWindowLinks();

  const startInProject = () => {
    setIsAddingProject(false);
    setView({ kind: "new" });
  };

  return (
    <SessionsProvider hosts={hosts}>
      <SidebarProvider className="h-svh bg-sidebar select-none">
        <Sidebar view={view} onView={setView} onAddProject={() => setIsAddingProject(true)} />
        <SidebarInset className="min-w-0 overflow-hidden">
          <Screen view={view} onView={setView} onAddProject={() => setIsAddingProject(true)} />
        </SidebarInset>
      </SidebarProvider>
      <AddProjectDialog
        isOpen={isAddingProject}
        onClose={() => setIsAddingProject(false)}
        onAdded={startInProject}
      />
    </SessionsProvider>
  );
}
