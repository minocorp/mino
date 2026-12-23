import { ChevronLeft, ChevronRight, Folder } from "lucide-react";
import { type KeyboardEvent, useState } from "react";
import type { KnownHost } from "@mino/client";
import type { Folder as FolderInfo } from "@mino/proto";

import { Badge } from "@mino/ui/components/badge";
import { Button } from "@mino/ui/components/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@mino/ui/components/input-group";
import { fileName } from "@/shared/lib/path";
import { closeOverlay } from "@/shared/model/overlay";
import { IconButton } from "@/shared/ui/IconButton";
import { addProject } from "../api/projects";
import { useFolder } from "../model/useFolder";

const isPath = (text: string) => /^[/~]/.test(text);

export function FolderBrowser({ host }: { host: KnownHost }) {
  const { folder, failure, open, create } = useFolder(host.id);
  const [query, setQuery] = useState("");
  const [isNaming, setIsNaming] = useState(false);

  const wanted = query.trim();
  const folders = folder?.folders ?? [];
  const shown = isPath(wanted)
    ? folders
    : folders.filter(({ name }) => name.toLowerCase().includes(wanted.toLowerCase()));
  const isAdded = (path: string) => host.projects.some((project) => project.path === path);

  const openFolder = (path: string | null) => {
    setQuery("");
    setIsNaming(false);
    void open(path);
  };

  const add = async (path: string) => {
    if (await addProject(host.id, path)) closeOverlay();
  };

  const createFolder = (name: string) => {
    setIsNaming(false);
    if (folder) void create(folder.path, name);
  };

  const handleQueryKey = (event: KeyboardEvent) => {
    if (event.key === "Enter" && !event.nativeEvent.isComposing && isPath(wanted)) openFolder(wanted);
  };

  return (
    <>
      <div className="px-5 pb-2.5">
        <InputGroup>
          <InputGroupInput
            autoFocus
            spellCheck={false}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleQueryKey}
            placeholder="Filter or enter a path…"
            aria-label="Filter or enter a path"
          />
          {folder && (
            <InputGroupAddon>
              <Location folder={folder} onOpenParent={openFolder} />
            </InputGroupAddon>
          )}
        </InputGroup>
      </div>
      <div className="flex h-57 flex-col overflow-y-auto px-3 pb-2">
        {isNaming && <FolderNameField onCreate={createFolder} onCancel={() => setIsNaming(false)} />}
        {failure && <p className="p-2 text-destructive">{failure}</p>}
        {shown.map(({ path, name, is_git }) => (
          <FolderRow
            key={path}
            name={name}
            isGit={is_git}
            isAdded={isAdded(path)}
            onOpen={() => openFolder(path)}
            onAdd={() => void add(path)}
          />
        ))}
        {folder && !failure && shown.length === 0 && <p className="p-2 text-muted-foreground">No folders</p>}
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-border px-5 py-3">
        <Button variant="ghost" size="sm" disabled={!folder} onClick={() => setIsNaming(true)} className="-ml-2.5">
          New Folder
        </Button>
        <AddCurrentButton folder={folder} isAdded={isAdded} onAdd={(path) => void add(path)} />
      </div>
    </>
  );
}

function Location({
  folder: { parent, label, path },
  onOpenParent,
}: {
  folder: FolderInfo;
  onOpenParent: (path: string) => void;
}) {
  return (
    <>
      {parent && (
        <IconButton label="Parent folder" size="icon-xs" onClick={() => onOpenParent(parent)}>
          <ChevronLeft />
        </IconButton>
      )}
      <span title={path} className="max-w-40 shrink-0 truncate text-muted-foreground">
        {label}
      </span>
      <span className="text-subtle-foreground">/</span>
    </>
  );
}

function FolderNameField({ onCreate, onCancel }: { onCreate: (name: string) => void; onCancel: () => void }) {
  const [name, setName] = useState("");

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter" && name.trim()) onCreate(name.trim());
    if (event.key === "Escape") {
      event.stopPropagation();
      onCancel();
    }
  };

  return (
    <InputGroup className="mb-1 shrink-0">
      <InputGroupInput
        autoFocus
        value={name}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={onCancel}
        placeholder="Folder name"
        aria-label="New folder name"
      />
      <InputGroupAddon>
        <Folder className="size-3.5" />
      </InputGroupAddon>
    </InputGroup>
  );
}

function FolderRow({
  name,
  isGit,
  isAdded,
  onOpen,
  onAdd,
}: {
  name: string;
  isGit: boolean;
  isAdded: boolean;
  onOpen: () => void;
  onAdd: () => void;
}) {
  return (
    <div className="group/folder relative shrink-0">
      <button type="button" onClick={onOpen} className="row h-8 w-full gap-2 px-2">
        <Folder className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="truncate">{name}</span>
        {isGit && <Badge variant="secondary">Git</Badge>}
        {isAdded ? (
          <span className="ml-auto shrink-0 text-xs text-muted-foreground">Added</span>
        ) : (
          <ChevronRight className="ml-auto size-3 shrink-0 text-subtle-foreground group-hover/folder:invisible group-has-[[data-add]:focus-visible]/folder:invisible" />
        )}
      </button>
      {!isAdded && (
        <Button
          size="xs"
          data-add
          aria-label={`Add ${name}`}
          onClick={onAdd}
          className="absolute top-1.25 right-1.5 opacity-0 group-hover/folder:opacity-100 focus-visible:opacity-100"
        >
          Add
        </Button>
      )}
    </div>
  );
}

function AddCurrentButton({
  folder,
  isAdded,
  onAdd,
}: {
  folder: FolderInfo | null;
  isAdded: (path: string) => boolean;
  onAdd: (path: string) => void;
}) {
  if (!folder || folder.is_home) {
    return (
      <Button size="sm" disabled>
        Choose a Folder
      </Button>
    );
  }
  return (
    <Button size="sm" disabled={isAdded(folder.path)} onClick={() => onAdd(folder.path)}>
      {isAdded(folder.path) ? "Already Added" : `Add ${fileName(folder.path)}`}
    </Button>
  );
}
