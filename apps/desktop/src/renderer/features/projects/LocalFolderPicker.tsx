import { FolderPlus } from "lucide-react";
import { type DragEvent, useState } from "react";

import { addProject, pickLocalProject } from "@/actions/projects";
import { bridgeSync } from "@/client/bridge";
import { cn } from "@/lib/cn";
import { closeOverlay } from "@/state/overlay";

async function closeWhenAdded(adding: Promise<boolean>): Promise<void> {
  if (await adding) closeOverlay();
}

export function LocalFolderPicker() {
  const [isDraggedOver, setIsDraggedOver] = useState(false);

  const handleDragOver = (event: DragEvent) => {
    event.preventDefault();
    setIsDraggedOver(true);
  };

  const handleDrop = (event: DragEvent) => {
    event.preventDefault();
    setIsDraggedOver(false);
    const [file] = event.dataTransfer.files;
    const path = file && bridgeSync().pathForFile(file);
    if (path) void closeWhenAdded(addProject("local", path));
  };

  return (
    <div className="px-5 pb-5">
      <button
        type="button"
        onClick={() => void closeWhenAdded(pickLocalProject())}
        onDragOver={handleDragOver}
        onDragLeave={() => setIsDraggedOver(false)}
        onDrop={handleDrop}
        className={cn(
          "flex h-32 w-full cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed transition-colors",
          isDraggedOver ? "border-signal bg-signal/10" : "border-input hover:bg-state-hover",
        )}
      >
        <FolderPlus className="mb-2 size-5 text-muted-foreground" />
        <span className="font-medium">Choose a folder…</span>
        <span className="text-label text-muted-foreground">or drop one here</span>
      </button>
    </div>
  );
}
