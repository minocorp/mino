import { useState } from "react";
import { ChevronLeftIcon } from "lucide-react";

import type { KnownHost } from "@mino/client";
import { Button } from "@mino/ui/components/button";
import { DialogClose } from "@mino/ui/components/dialog";

import { splitPath } from "../format";
import { notifyError } from "../notify-error";
import { useWorkspace } from "../use-workspace";

import { FolderRow } from "./folder-row";
import { NewFolderForm } from "./new-folder-form";
import { useFolder } from "./use-folder";

type FolderPickerProps = {
  host: KnownHost;
  onAdded: () => void;
};

export function FolderPicker({ host, onAdded }: FolderPickerProps) {
  const { hosts, place } = useWorkspace();
  const { folder, failure, open, create } = useFolder(host.id);
  const [isNaming, setIsNaming] = useState(false);
  const parent = folder?.parent;
  const isAdded = (path: string) => host.projects.some((project) => project.path === path);
  const canAdd = folder !== null && !folder.is_home && !isAdded(folder.path);

  const move = (path?: string) => {
    setIsNaming(false);
    void open(path);
  };

  const add = async () => {
    if (!folder) {
      return;
    }
    try {
      const project = await hosts.link(host.id).addProject(folder.path);
      place.set({ host: host.id, project: project.id });
      onAdded();
    } catch (error) {
      notifyError(error);
    }
  };

  return (
    <>
      <div className="flex h-9 items-center justify-between gap-3 border-y pr-2 pl-5">
        <span className="truncate text-muted-foreground" title={folder?.path}>
          {folder?.label}
        </span>
        <Button variant="ghost" size="xs" disabled={!folder} onClick={() => setIsNaming(true)}>
          New folder
        </Button>
      </div>
      {isNaming && (
        <NewFolderForm
          onCancel={() => setIsNaming(false)}
          onCreate={(name) => void create(name).then(() => setIsNaming(false))}
        />
      )}
      <div className="scrollbar-thin h-56 overflow-y-auto p-2">
        {parent && (
          <button
            type="button"
            onClick={() => move(parent)}
            className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-muted-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset"
          >
            <ChevronLeftIcon className="size-4" />
            Back
          </button>
        )}
        {failure && <p className="px-3 py-2 text-destructive">{failure}</p>}
        {folder?.folders.map((inner) => (
          <FolderRow key={inner.path} folder={inner} isAdded={isAdded(inner.path)} onOpen={() => move(inner.path)} />
        ))}
        {folder?.folders.length === 0 && (
          <p className="px-3 py-2 text-muted-foreground">No folders in here. You can still add this one.</p>
        )}
      </div>
      <div className="flex items-center justify-end gap-2 border-t p-3">
        <DialogClose render={<Button variant="ghost" size="sm" />}>Cancel</DialogClose>
        <Button size="sm" disabled={!canAdd} onClick={() => void add()}>
          {addLabel(folder?.path, folder?.is_home ?? true, isAdded)}
        </Button>
      </div>
    </>
  );
}

function addLabel(path: string | undefined, isHome: boolean, isAdded: (path: string) => boolean): string {
  if (path === undefined || isHome) {
    return "Choose a folder";
  }
  return isAdded(path) ? "Already added" : `Add ${splitPath(path).name}`;
}
