import { cn } from "../../lib/utils";

export function Kbd({ keys, className }: { keys: string; className?: string }) {
  return (
    <kbd
      className={cn(
        "inline-flex items-center justify-center min-w-[20px] min-h-[20px] px-1 rounded-sm bg-muted text-muted-foreground text-[12px] leading-none font-medium font-sans",
        className,
      )}
    >
      {keys}
    </kbd>
  );
}

export function Spinner({ side = 14, className }: { side?: number; className?: string }) {
  return (
    <span
      aria-label="Loading"
      style={{ width: side, height: side }}
      className={cn(
        "inline-block shrink-0 rounded-full border-[1.75px] border-muted-foreground/30 border-t-muted-foreground animate-spin",
        className,
      )}
    />
  );
}

export function BreathingDot({ side = 6, className }: { side?: number; className?: string }) {
  return (
    <span
      style={{ width: side, height: side }}
      className={cn("inline-block shrink-0 rounded-full bg-muted-foreground mino-breathe", className)}
    />
  );
}
