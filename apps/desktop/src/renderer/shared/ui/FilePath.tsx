import { cn } from "cn";

import { fileFolder, fileName } from "@/shared/lib/path";

export function FilePath({ path, className }: { path: string; className?: string }) {
  const folder = fileFolder(path);
  return (
    <span title={path} className={cn("flex min-w-0 flex-1 items-center gap-2", className)}>
      <span className="shrink-0 text-foreground">{fileName(path)}</span>
      {folder && (
        <span dir="rtl" className="min-w-0 truncate text-left text-muted-foreground">
          <bdi>{folder}</bdi>
        </span>
      )}
    </span>
  );
}
