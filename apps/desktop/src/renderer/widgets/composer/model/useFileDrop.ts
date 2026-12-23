import { useEffect, useRef, useState } from "react";

const OPEN_DIALOG = "[data-slot=dialog-content], [data-slot=alert-dialog-content]";

export interface FileDrag {
  count: number;
  isImages: boolean;
}

interface Dropped {
  files: File[];
  folderCount: number;
}

function readDrag({ dataTransfer }: DragEvent): FileDrag | null {
  if (!dataTransfer?.types.includes("Files") || document.querySelector(OPEN_DIALOG)) return null;
  const items = [...dataTransfer.items].filter(({ kind }) => kind === "file");
  return { count: items.length, isImages: items.length > 0 && items.every(({ type }) => type.startsWith("image/")) };
}

function readDropped({ dataTransfer }: DragEvent): Dropped {
  const items = [...(dataTransfer?.items ?? [])].filter(({ kind }) => kind === "file");
  const isFolder = (item: DataTransferItem) => item.webkitGetAsEntry()?.isDirectory ?? false;
  const files = items.filter((item) => !isFolder(item)).flatMap((item) => item.getAsFile() ?? []);
  return { files, folderCount: items.filter(isFolder).length };
}

function isSameDrag(a: FileDrag | null, b: FileDrag): boolean {
  return a?.count === b.count && a.isImages === b.isImages;
}

export function useFileDrop(canDrop: boolean, onDrop: (dropped: Dropped) => void): FileDrag | null {
  const [drag, setDrag] = useState<FileDrag | null>(null);
  const latest = useRef({ canDrop, onDrop });
  latest.current = { canDrop, onDrop };

  useEffect(() => {
    const controller = new AbortController();
    const beforeEditor = { capture: true, signal: controller.signal };
    const claim = (event: DragEvent): FileDrag | null => {
      const next = readDrag(event);
      if (!next) return null;
      event.preventDefault();
      event.stopPropagation();
      return next;
    };
    const over = (event: DragEvent) => {
      const next = claim(event);
      if (!next) return;
      if (event.dataTransfer) event.dataTransfer.dropEffect = latest.current.canDrop ? "copy" : "none";
      setDrag((current) => (isSameDrag(current, next) ? current : next));
    };
    const leave = (event: DragEvent) => event.relatedTarget === null && setDrag(null);
    const drop = (event: DragEvent) => {
      setDrag(null);
      if (claim(event) && latest.current.canDrop) latest.current.onDrop(readDropped(event));
    };
    window.addEventListener("dragenter", over, beforeEditor);
    window.addEventListener("dragover", over, beforeEditor);
    window.addEventListener("dragleave", leave, beforeEditor);
    window.addEventListener("drop", drop, beforeEditor);
    return () => controller.abort();
  }, []);

  return drag;
}
