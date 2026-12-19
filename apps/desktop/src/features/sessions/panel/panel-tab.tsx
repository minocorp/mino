import { FileDiffIcon, SquareTerminalIcon, XIcon } from "lucide-react";

import { cn } from "@mino/ui/lib/utils";

import { tabId, tabLabel, tabPanelId, type PanelTab as Tab } from "./panel-state";

type PanelTabProps = {
  tab: Tab;
  isActive: boolean;
  onPick: () => void;
  onClose: () => void;
};

const MIDDLE_BUTTON = 1;

export function PanelTab({ tab, isActive, onPick, onClose }: PanelTabProps) {
  const label = tabLabel(tab);
  const Icon = tab.kind === "changes" ? FileDiffIcon : SquareTerminalIcon;

  return (
    <div
      className={cn(
        "group/tab flex h-8 shrink-0 items-center rounded-md text-sm",
        isActive ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
      )}
    >
      <button
        type="button"
        role="tab"
        id={tabId(tab)}
        aria-selected={isActive}
        aria-controls={tabPanelId(tab)}
        onClick={onPick}
        onAuxClick={(event) => {
          if (event.button === MIDDLE_BUTTON) {
            onClose();
          }
        }}
        className="flex h-full items-center gap-1.5 rounded-md pr-1 pl-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        <Icon className="size-3.5 shrink-0" />
        {label}
      </button>
      <button
        type="button"
        aria-label={`Close ${label}`}
        title={`Close ${label}`}
        onClick={onClose}
        className={cn(
          "mr-1 flex size-5 items-center justify-center rounded text-muted-foreground outline-none hover:bg-background hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/50",
          !isActive && "opacity-0 group-hover/tab:opacity-100",
        )}
      >
        <XIcon className="size-3" />
      </button>
    </div>
  );
}
