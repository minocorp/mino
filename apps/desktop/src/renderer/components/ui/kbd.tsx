import { cn } from "@/lib/cn";

export function Kbd({ keys, className }: { keys: string; className?: string }) {
  return (
    <kbd
      className={cn(
        "inline-flex h-4.5 min-w-4.5 shrink-0 items-center justify-center rounded-sm bg-state-selected px-1 font-sans text-caption font-medium text-muted-foreground",
        className,
      )}
    >
      {keys}
    </kbd>
  );
}
