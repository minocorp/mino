import { useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@mino/ui/components/alert-dialog";

import type { ListItem } from "./list";

type DeleteSessionDialogProps = {
  item: ListItem;
  onDelete: () => void;
  onClosed: () => void;
};

export function DeleteSessionDialog({ item: { session }, onDelete, onClosed }: DeleteSessionDialogProps) {
  const [isOpen, setIsOpen] = useState(true);

  const confirm = () => {
    setIsOpen(false);
    onDelete();
  };

  return (
    <AlertDialog
      open={isOpen}
      onOpenChange={setIsOpen}
      onOpenChangeComplete={(isShown) => !isShown && onClosed()}
    >
      <AlertDialogContent className="sm:max-w-sm">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-base">Delete this session?</AlertDialogTitle>
          <AlertDialogDescription className="wrap-anywhere">
            “{session.title}” will be deleted{session.status === "working" && " and its agent will stop"}.{" "}
            {session.worktree_branch
              ? "Its worktree goes too, unless it holds work that is not on another branch."
              : "Your files and branches stay as they are."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={confirm}>
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
