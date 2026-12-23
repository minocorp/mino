import { cn } from "cn";
import type { ReactNode } from "react";

const DIVIDERS =
  "[&>*+*]:relative [&>*+*]:before:absolute [&>*+*]:before:inset-x-3.5 [&>*+*]:before:top-0 [&>*+*]:before:h-px [&>*+*]:before:bg-border";

export function SettingGroup({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section>
      {title && <h3 className="pb-2 text-xs font-medium text-muted-foreground">{title}</h3>}
      <div className={cn("surface", DIVIDERS)}>{children}</div>
    </section>
  );
}

export function SettingField({
  title,
  detail,
  error,
  children,
}: {
  title: string;
  detail?: string;
  error?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-12 items-center gap-4 py-2 pr-3 pl-3">
      <div className="min-w-0 flex-1">
        <div className="font-medium">{title}</div>
        {detail && (
          <div title={detail} className="truncate text-xs text-muted-foreground">
            {detail}
          </div>
        )}
        {error && (
          <div role="alert" className="pt-0.5 text-xs text-destructive">
            {error}
          </div>
        )}
      </div>
      {children}
    </div>
  );
}
