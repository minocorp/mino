import type { UndoScope } from "@mino/client";
import type { MenuAction } from "@mino/ui/components/action-menu";

import { countOf } from "../format";

export type TurnUndo = {
  files: number;
  run: (scope: UndoScope) => void;
};

export function undoActions({ files, run }: TurnUndo): MenuAction[] {
  if (files === 0) {
    return [{ label: "Undo from here", run: () => run("messages") }];
  }
  return [
    { label: "Undo messages and files", hint: countOf(files, "file"), run: () => run("everything") },
    { label: "Undo messages only", run: () => run("messages") },
  ];
}
