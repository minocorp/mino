type LineCountsProps = {
  added?: number;
  removed?: number;
};

export function LineCounts({ added, removed }: LineCountsProps) {
  return (
    <span className="flex shrink-0 gap-1.5 tabular-nums empty:hidden">
      {!!added && <span className="text-success">+{added}</span>}
      {!!removed && <span className="text-destructive">−{removed}</span>}
    </span>
  );
}
