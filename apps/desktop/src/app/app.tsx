import { useState } from "react";

import { SidebarInset, SidebarProvider, SidebarTrigger } from "@mino/ui/components/sidebar";

import { SettingsScreen } from "../features/settings";

import { Sidebar, type View } from "./sidebar";
import { useDaemonStatus } from "./use-daemon-status";

const SCREENS: Record<View, () => React.ReactElement> = {
  Settings: SettingsScreen,
} as const;

export function App() {
  const [view, setView] = useState<keyof typeof SCREENS>("Settings");
  const status = useDaemonStatus();
  const Screen = SCREENS[view];

  return (
    <SidebarProvider className="h-svh select-none bg-sidebar">
      <Sidebar views={Object.keys(SCREENS) as View[]} active={view} onSelect={setView} status={status} />
      <SidebarInset className="overflow-hidden">
        <header data-tauri-drag-region className="flex h-10 shrink-0 items-center px-2">
          <SidebarTrigger />
        </header>
        <div className="flex-1 overflow-auto px-7 pb-7">
          <Screen />
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
