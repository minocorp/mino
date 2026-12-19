import { FileDiffIcon, PlusIcon, SquareTerminalIcon } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@mino/ui/components/dropdown-menu";
import { hotkeyLabel } from "@mino/ui/lib/hotkey";

import { IconButton } from "../icon-button";

import { PanelTab } from "./panel-tab";
import { tabKey, type PanelTab as Tab } from "./panel-state";

type PanelTabsProps = {
  tabs: readonly Tab[];
  active: number;
  canOpenTerminal: boolean;
  onPick: (index: number) => void;
  onClose: (index: number) => void;
  onShowChanges: () => void;
  onOpenTerminal: () => void;
};

export function PanelTabs({
  tabs,
  active,
  canOpenTerminal,
  onPick,
  onClose,
  onShowChanges,
  onOpenTerminal,
}: PanelTabsProps) {
  const hasChanges = tabs.some(({ kind }) => kind === "changes");

  return (
    <div data-tauri-drag-region className="flex h-12 shrink-0 items-center gap-1 px-2">
      <div role="tablist" aria-label="Panel" className="flex min-w-0 items-center gap-1 overflow-x-auto">
        {tabs.map((tab, index) => (
          <PanelTab
            key={tabKey(tab)}
            tab={tab}
            isActive={index === active}
            onPick={() => onPick(index)}
            onClose={() => onClose(index)}
          />
        ))}
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger render={<IconButton label="New tab" className="shrink-0 aria-expanded:bg-muted" />}>
          <PlusIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-52">
          <DropdownMenuItem disabled={hasChanges} onClick={onShowChanges}>
            <FileDiffIcon />
            Changes
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!canOpenTerminal} onClick={onOpenTerminal}>
            <SquareTerminalIcon />
            New terminal
            <DropdownMenuShortcut>{hotkeyLabel("t")}</DropdownMenuShortcut>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
