import { cn } from "cn";
import { FolderPlus } from "lucide-react";
import { type DragEvent, useState } from "react";

import { bridgeSync } from "@/shared/api/bridge";
import { closeOverlay } from "@/shared/model/overlay";
import { addProject, pickLocalProject } from "../api/projects";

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
    <div className="px-4 pb-4">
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
        <span className="text-xs text-muted-foreground">or drop one here</span>
      </button>
    </div>
  );
}
