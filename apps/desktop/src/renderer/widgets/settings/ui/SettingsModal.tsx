import { Keyboard, type LucideIcon, Monitor, Palette } from "lucide-react";
import { type ComponentType, useRef } from "react";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@mino/ui/components/dialog";
import { closeOverlay, openOverlay, type SettingsTab } from "@/shared/model/overlay";
import { NavButton } from "@/shared/ui/NavButton";
import { AppearanceSettings } from "./AppearanceSettings";
import { ComputerSettings } from "./ComputerSettings";
import { ShortcutSettings } from "./ShortcutSettings";

interface Section {
  label: string;
  title: string;
  icon: LucideIcon;
  content: ComponentType;
}

const SECTIONS: Record<SettingsTab, Section> = {
  computer: { label: "Computer", title: "This Computer", icon: Monitor, content: ComputerSettings },
  appearance: { label: "Appearance", title: "Appearance", icon: Palette, content: AppearanceSettings },
  shortcuts: { label: "Shortcuts", title: "Keyboard Shortcuts", icon: Keyboard, content: ShortcutSettings },
};

const TABS = Object.keys(SECTIONS) as SettingsTab[];

export function SettingsModal({ openTab }: { openTab: SettingsTab | null }) {
  const popupRef = useRef<HTMLDivElement>(null);
  const shownTab = useRef<SettingsTab>("computer");
  if (openTab) shownTab.current = openTab;
  const { title, content: Content } = SECTIONS[shownTab.current];

  return (
    <Dialog open={openTab !== null} onOpenChange={(next) => !next && closeOverlay()}>
      <DialogContent
        ref={popupRef}
        initialFocus={popupRef}
        data-testid="settings-modal"
        className="flex h-125 gap-0 overflow-hidden p-0 max-sm:flex-col sm:max-w-170"
      >
        <nav className="flex w-43 shrink-0 flex-col gap-px bg-sidebar p-2 max-sm:w-full max-sm:flex-row max-sm:pr-12 max-sm:*:w-auto max-sm:[&_svg]:hidden">
          <h2 className="p-2 text-xs font-medium text-muted-foreground max-sm:sr-only">Settings</h2>
          {TABS.map((tab) => (
            <SectionButton key={tab} tab={tab} isCurrent={tab === shownTab.current} />
          ))}
        </nav>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <DialogHeader className="px-4 pt-4 pb-3">
            <DialogTitle className="text-lg font-semibold">{title}</DialogTitle>
          </DialogHeader>
          <div key={shownTab.current} className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-1 pb-4">
            <Content />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SectionButton({ tab, isCurrent }: { tab: SettingsTab; isCurrent: boolean }) {
  const { label, icon: Icon } = SECTIONS[tab];
  return (
    <NavButton
      icon={<Icon />}
      label={label}
      isCurrent={isCurrent}
      onClick={() => openOverlay({ kind: "settings", tab })}
    />
  );
}
