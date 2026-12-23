import type { Editor } from "@tiptap/react";
import { FileText, Paperclip, Plus, SquareSlash } from "lucide-react";
import { type ChangeEvent, useRef } from "react";

import { IconButton } from "@/components/ui/button";
import { Menu, MenuItem } from "@/components/ui/menu";
import { readText } from "./draftDocument";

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
      <Menu
        side="top"
        className="w-49"
        finalFocus={() => editor.view.dom}
        trigger={
          <IconButton label="Add files or commands">
            <Plus />
          </IconButton>
        }
      >
        <MenuItem title="Upload Files…" icon={<Paperclip />} onClick={() => fileInputRef.current?.click()} />
        {canMention && <MenuItem title="Mention a File" icon={<FileText />} onClick={startMention} />}
        {canRunCommand && <MenuItem title="Run a Command" icon={<SquareSlash />} onClick={startCommand} />}
      </Menu>
    </>
  );
}
