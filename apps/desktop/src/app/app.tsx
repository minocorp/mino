import { useState } from "react";

import { InboxScreen } from "../features/inbox";
import { MemoryScreen } from "../features/memory";
import { SettingsScreen } from "../features/settings";
import { TasksScreen } from "../features/tasks";

import { Sidebar, type View } from "./sidebar";
import { useDaemonStatus } from "./use-daemon-status";

const SCREENS: Record<View, () => React.ReactElement> = {
  Inbox: InboxScreen,
  Tasks: TasksScreen,
  Memory: MemoryScreen,
  Settings: SettingsScreen,
} as const;

export function App() {
  const [view, setView] = useState<keyof typeof SCREENS>("Inbox");
  const status = useDaemonStatus();
  const Screen = SCREENS[view];

  return (
    <div className="flex h-screen select-none bg-base text-text">
      <Sidebar views={Object.keys(SCREENS) as View[]} active={view} onSelect={setView} status={status} />
      <main className="p-7">
        <Screen />
      </main>
    </div>
  );
}
