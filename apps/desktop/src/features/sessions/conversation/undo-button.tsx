import { Undo2Icon } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@mino/ui/components/dropdown-menu";

import { IconButton } from "../icon-button";

import { undoActions, type TurnUndo } from "./undo";

const LABEL = "Undo from here";

type UndoButtonProps = {
  undo: TurnUndo;
};

export function UndoButton({ undo }: UndoButtonProps) {
  const actions = undoActions(undo);

  if (actions.length === 1) {
    return (
      <IconButton label={LABEL} className="size-6.5" onClick={actions[0].run}>
        <Undo2Icon className="size-3.5" />
      </IconButton>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<IconButton label={LABEL} className="size-6.5" />}>
        <Undo2Icon className="size-3.5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-58">
        {actions.map(({ label, hint, run }) => (
          <DropdownMenuItem key={label} onClick={run}>
            {label}
            {hint && <span className="ml-auto pl-4 text-xs text-muted-foreground">{hint}</span>}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
