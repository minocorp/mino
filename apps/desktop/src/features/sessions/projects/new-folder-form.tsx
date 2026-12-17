import { useState, type FormEvent, type KeyboardEvent } from "react";

import { Input } from "@mino/ui/components/input";

type NewFolderFormProps = {
  onCreate: (name: string) => void;
  onCancel: () => void;
};

export function NewFolderForm({ onCreate, onCancel }: NewFolderFormProps) {
  const [name, setName] = useState("");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (name.trim()) {
      onCreate(name.trim());
    }
  };

  const cancelOnEscape = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      onCancel();
    }
  };

  return (
    <form onSubmit={submit} className="p-2 pb-0">
      <Input
        autoFocus
        aria-label="Folder name"
        placeholder="Folder name, then Enter"
        value={name}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={cancelOnEscape}
        className="h-8"
      />
    </form>
  );
}
