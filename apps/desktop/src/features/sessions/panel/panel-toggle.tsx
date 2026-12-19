import { PanelRightIcon } from "lucide-react";

import { hotkeyLabel } from "@mino/ui/lib/hotkey";

import { IconButton } from "../icon-button";

type PanelToggleProps = {
  isOpen: boolean;
  onToggle: () => void;
};

export function PanelToggle({ isOpen, onToggle }: PanelToggleProps) {
  const label = isOpen ? "Hide panel" : "Show panel";

  return (
    <IconButton
      label={label}
      title={`${label} (${hotkeyLabel("j")})`}
      aria-pressed={isOpen}
      onClick={onToggle}
      className="-mr-1.5 shrink-0 aria-pressed:bg-muted aria-pressed:text-foreground"
    >
      <PanelRightIcon />
    </IconButton>
  );
}
