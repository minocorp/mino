import { Plus, RefreshCw, Settings } from "lucide-react";

import { useUpdate } from "@/entities/update";
import { bridgeSync } from "@/shared/api/bridge";
import { formatShortcut } from "@/shared/config/shortcuts";
import { runCommand } from "@/shared/model/commands";
import { useOverlay } from "@/shared/model/overlay";
import { useMino } from "@/shared/model/store";
import { Kbd } from "@mino/ui/components/kbd";
import { NavButton } from "@/shared/ui/NavButton";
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
      <NavButton
        icon={<Plus />}
        label="New Session"
        hint={<Kbd>{formatShortcut("new-session", bridgeSync().platform)}</Kbd>}
        isCurrent={isNewSession}
        data-testid="btn-new-session"
        onClick={() => runCommand("new-session")}
      />
      <SessionList />
      {hasUpdate && (
        <NavButton
          icon={<RefreshCw />}
          label="Restart to Update"
          isCurrent={false}
          data-testid="btn-install-update"
          onClick={() => void bridgeSync().installUpdate()}
        />
      )}
      <NavButton
        icon={<Settings />}
        label="Settings"
        isCurrent={isSettingsOpen}
        data-testid="btn-settings"
        onClick={() => runCommand("open-settings")}
      />
    </aside>
  );
}
