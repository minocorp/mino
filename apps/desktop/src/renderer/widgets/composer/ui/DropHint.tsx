import { cn } from "cn";
import { ImagePlus, Paperclip } from "lucide-react";

import { formatCount } from "@/shared/lib/format";
import type { FileDrag } from "../model/useFileDrop";

export function DropHint({ drag: { count, isImages }, canDrop }: { drag: FileDrag; canDrop: boolean }) {
  const Icon = isImages ? ImagePlus : Paperclip;
  return (
    <div
      data-testid="drop-hint"
      className={cn(
        "pointer-events-none absolute inset-0 z-20 flex animate-in items-center justify-center gap-2 rounded-2xl border border-dashed bg-raised font-medium duration-100 fade-in-0",
        canDrop ? "border-signal" : "border-input text-muted-foreground",
      )}
    >
      {canDrop && <Icon className="size-4 text-signal" />}
      {canDrop
        ? `Drop to attach ${formatCount(count, isImages ? "image" : "file")}`
        : "Answer the question before attaching files"}
    </div>
  );
}
