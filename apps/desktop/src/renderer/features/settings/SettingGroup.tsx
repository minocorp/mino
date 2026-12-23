import type { ReactNode } from "react";

export function SettingGroup({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section>
      {title && <h3 className="px-1 pb-1.5 text-label font-medium text-muted-foreground">{title}</h3>}
      <div className="surface divide-y divide-border">{children}</div>
    </section>
  );
}

export function SettingField({ title, detail, children }: { title: string; detail?: string; children: ReactNode }) {
  return (
    <div className="flex min-h-11 items-center gap-3 py-2 pr-3 pl-3.5">
      <div className="min-w-0 flex-1">
        <div>{title}</div>
        {detail && (
          <div title={detail} className="truncate text-label text-muted-foreground">
            {detail}
          </div>
        )}
      </div>
      {children}
    </div>
  );
}
