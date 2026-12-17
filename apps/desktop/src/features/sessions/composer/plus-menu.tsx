import { useRef, type ChangeEvent, type RefObject } from "react";
import { FileIcon, PaperclipIcon, PlusIcon, SquareSlashIcon } from "lucide-react";

import { Button } from "@mino/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@mino/ui/components/dropdown-menu";

type PlusMenuProps = {
  box: RefObject<HTMLTextAreaElement | null>;
  onFiles?: (files: Iterable<File>) => void;
  onMention?: () => void;
  onCommand?: () => void;
};

export function PlusMenu({ box, onFiles, onMention, onCommand }: PlusMenuProps) {
  const picker = useRef<HTMLInputElement>(null);

  const addPicked = ({ target }: ChangeEvent<HTMLInputElement>) => {
    onFiles?.([...(target.files ?? [])]);
    target.value = "";
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button variant="ghost" size="icon-sm" aria-label="Add" title="Add" className="aria-expanded:bg-muted" />}
        >
          <PlusIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent finalFocus={box} className="w-58">
          {onFiles && (
            <DropdownMenuItem onClick={() => picker.current?.click()}>
              <PaperclipIcon />
              Upload files or images
            </DropdownMenuItem>
          )}
          {onMention && (
            <DropdownMenuItem onClick={onMention}>
              <FileIcon />
              Add project files
              <DropdownMenuShortcut>@</DropdownMenuShortcut>
            </DropdownMenuItem>
          )}
          {onCommand && (
            <DropdownMenuItem onClick={onCommand}>
              <SquareSlashIcon />
              Use a command
              <DropdownMenuShortcut>/</DropdownMenuShortcut>
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <input ref={picker} type="file" multiple hidden aria-label="Upload files or images" onChange={addPicked} />
    </>
  );
}
