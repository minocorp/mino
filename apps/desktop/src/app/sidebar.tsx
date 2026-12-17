import { SettingsIcon, type LucideIcon } from "lucide-react";

import type { Status } from "@mino/client";
import {
  Sidebar as SidebarRoot,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@mino/ui/components/sidebar";
import { cn } from "@mino/ui/lib/utils";

import { Logo } from "./logo";

export type View = "Settings";

const ICONS: Record<View, LucideIcon> = {
  Settings: SettingsIcon,
};

type SidebarProps = {
  views: View[];
  active: View;
  onSelect: (view: View) => void;
  status: Status | null;
};

export function Sidebar({ views, active, onSelect, status }: SidebarProps) {
  return (
    <SidebarRoot variant="inset">
      <SidebarHeader data-tauri-drag-region className="h-10 justify-center pl-20">
        <Logo className="pointer-events-none h-4 w-auto self-start" />
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarMenu>
            {views.map((view) => {
              const Icon = ICONS[view];
              return (
                <SidebarMenuItem key={view}>
                  <SidebarMenuButton isActive={view === active} onClick={() => onSelect(view)}>
                    <Icon />
                    <span>{view}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              );
            })}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <span className={cn("px-2 text-xs", status ? "text-muted-foreground" : "text-warning")}>
          {status ? `daemon ${status.version}` : "daemon off"}
        </span>
      </SidebarFooter>
    </SidebarRoot>
  );
}
