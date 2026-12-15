import { SettingsIcon, type LucideIcon } from "lucide-react";

import type { StatusResult } from "@mino/client";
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

export type View = "Settings";

const ICONS: Record<View, LucideIcon> = {
  Settings: SettingsIcon,
};

type SidebarProps = {
  views: View[];
  active: View;
  onSelect: (view: View) => void;
  status: StatusResult | null;
};

export function Sidebar({ views, active, onSelect, status }: SidebarProps) {
  return (
    <SidebarRoot variant="inset">
      <SidebarHeader data-tauri-drag-region className="h-10 justify-center pl-20">
        <span data-tauri-drag-region className="text-sm font-semibold">
          mino
        </span>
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
