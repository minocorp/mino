import type { Editor } from "@tiptap/react";
import { FileText, Paperclip, Plus, SquareSlash } from "lucide-react";
import { type ChangeEvent, useRef } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@mino/ui/components/dropdown-menu";
import { IconButton } from "@/shared/ui/IconButton";
import { readText } from "../lib/draftDocument";

export function AddMenu({
  editor,
  canMention,
  canRunCommand,
  onAddFiles,
}: {
  editor: Editor;
  canMention: boolean;
  canRunCommand: boolean;
  onAddFiles: (files: File[]) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFiles = ({ target }: ChangeEvent<HTMLInputElement>) => {
    onAddFiles([...(target.files ?? [])]);
    target.value = "";
  };

  const startMention = () => {
    const needsSpace = /\S$/.test(readText(editor));
    editor
      .chain()
      .focus("end")
      .insertContent(needsSpace ? " @" : "@")
      .run();
  };

  const startCommand = () => {
    editor.chain().focus("start").insertContent("/").run();
  };

  return (
    <>
      <input ref={fileInputRef} type="file" multiple hidden onChange={handleFiles} />
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <IconButton label="Add Files or Commands">
              <Plus />
            </IconButton>
          }
        />
        <DropdownMenuContent side="top" className="w-49" finalFocus={() => editor.view.dom}>
          <DropdownMenuItem onClick={() => fileInputRef.current?.click()}>
            <Paperclip />
            Upload Files…
          </DropdownMenuItem>
          {canMention && (
            <DropdownMenuItem onClick={startMention}>
              <FileText />
              Mention a File
            </DropdownMenuItem>
          )}
          {canRunCommand && (
            <DropdownMenuItem onClick={startCommand}>
              <SquareSlash />
              Run a Command
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
