import { Plus, RefreshCw, Settings } from "lucide-react";
import type { ReactNode } from "react";

import { bridgeSync } from "@/client/bridge";
import { runCommand } from "@/commands/commands";
import { useOverlay } from "@/state/overlay";
import { useMino } from "@/state/store";
import { useUpdate } from "@/state/updates";
import { SessionList } from "./SessionList";

export function Sidebar({ width }: { width: number }) {
  const isNewSession = useMino((s) => s.route.kind === "newSession");
  const hasUpdate = useUpdate((s) => s.update.kind === "ready");
  const isSettingsOpen = useOverlay((s) => s.overlay?.kind === "settings");

  return (
    <aside
      data-testid="sidebar"
      style={{ width }}
      className="flex h-full shrink-0 flex-col gap-1 bg-sidebar px-2 pt-0.5 pb-2"
    >
      <SidebarButton
        icon={<Plus />}
        label="New Session"
        isCurrent={isNewSession}
        testId="btn-new-session"
        onClick={() => runCommand("new-session")}
      />
      <SessionList />
      {hasUpdate && (
        <SidebarButton
          icon={<RefreshCw />}
          label="Restart to Update"
          isCurrent={false}
          testId="btn-install-update"
          onClick={() => void bridgeSync().installUpdate()}
        />
      )}
      <SidebarButton
        icon={<Settings />}
        label="Settings"
        isCurrent={isSettingsOpen}
        testId="btn-settings"
        onClick={() => runCommand("open-settings")}
      />
    </aside>
  );
}

function SidebarButton({
  icon,
  label,
  isCurrent,
  onClick,
  testId,
}: {
  icon: ReactNode;
  label: string;
  isCurrent: boolean;
  onClick: () => void;
  testId: string;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-current={isCurrent}
      data-selected={isCurrent}
      onClick={onClick}
      className="row group/nav h-7.5 w-full shrink-0 gap-2 px-2"
    >
      <span className="text-muted-foreground transition-colors group-data-[selected=true]/nav:text-foreground [&_svg]:size-4">
        {icon}
      </span>
      {label}
    </button>
  );
}
