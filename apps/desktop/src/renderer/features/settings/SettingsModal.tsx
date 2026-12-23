import { Keyboard, type LucideIcon, Monitor, Palette } from "lucide-react";
import { type ComponentType, useRef } from "react";

import { Dialog, DialogHeader } from "@/components/ui/dialog";
import { closeOverlay, openOverlay, type SettingsTab } from "@/state/overlay";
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
  const shownTab = useRef<SettingsTab>("computer");
  if (openTab) shownTab.current = openTab;
  const { title, content: Content } = SECTIONS[shownTab.current];

  return (
    <Dialog open={openTab !== null} onClose={closeOverlay} testId="settings-modal" className="flex h-125 max-w-170">
      <nav className="flex w-43 shrink-0 flex-col gap-px border-r border-border bg-sidebar p-2">
        <h2 className="px-2 pt-2 pb-2 text-label font-medium text-muted-foreground">Settings</h2>
        {TABS.map((tab) => (
          <SectionButton key={tab} tab={tab} isSelected={tab === shownTab.current} />
        ))}
      </nav>
      <div className="flex min-w-0 flex-1 flex-col">
        <DialogHeader title={title} onClose={closeOverlay} />
        <div key={shownTab.current} className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 pt-1 pb-5">
          <Content />
        </div>
      </div>
    </Dialog>
  );
}

function SectionButton({ tab, isSelected }: { tab: SettingsTab; isSelected: boolean }) {
  const { label, icon: Icon } = SECTIONS[tab];
  return (
    <button
      type="button"
      aria-current={isSelected}
      data-selected={isSelected}
      onClick={() => openOverlay({ kind: "settings", tab })}
      className="row group/section h-7.5 w-full gap-2 px-2"
    >
      <Icon className="size-4 text-muted-foreground group-data-[selected=true]/section:text-foreground" />
      {label}
    </button>
  );
}
