import { useState } from "react";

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
    <div className="flex h-screen select-none bg-base text-text">
      <Sidebar views={Object.keys(SCREENS) as View[]} active={view} onSelect={setView} status={status} />
      <main className="p-7">
        <Screen />
      </main>
    </div>
  );
}
