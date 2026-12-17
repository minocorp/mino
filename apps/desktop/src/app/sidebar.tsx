import { SettingsIcon } from "lucide-react";

import {
  Sidebar as SidebarRoot,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@mino/ui/components/sidebar";

import { SessionList } from "../features/sessions";

import { Logo } from "./logo";
import type { View } from "./view";

type SidebarProps = {
  view: View;
  onView: (view: View) => void;
  onAddProject: () => void;
};

export function Sidebar({ view, onView, onAddProject }: SidebarProps) {
  return (
    <SidebarRoot variant="inset">
      <SidebarHeader data-tauri-drag-region className="h-10 justify-center pl-20">
        <Logo className="pointer-events-none h-4 w-auto self-start" />
      </SidebarHeader>
      <SessionList
        current={view.kind === "session" ? view.session : null}
        onOpen={(session) => onView({ kind: "session", session })}
        onNew={() => onView({ kind: "new" })}
        onAddProject={onAddProject}
      />
      <SidebarFooter className="px-0 pt-1 pb-0">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton isActive={view.kind === "settings"} onClick={() => onView({ kind: "settings" })}>
              <SettingsIcon />
              <span>Settings</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </SidebarRoot>
  );
}
