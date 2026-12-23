import { Laptop, Server } from "lucide-react";
import { isHostOffline, type KnownHost } from "@mino/client";

import { cn } from "@/lib/cn";

export function HostTabs({
  hosts,
  selectedId,
  onSelect,
}: {
  hosts: KnownHost[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="px-5 pb-3.5">
      <div
        role="group"
        aria-label="Computer"
        className="mino-scroll-none flex items-center overflow-x-auto rounded-full bg-state-selected p-0.5"
      >
        {hosts.map(({ id, name, isLocal, state }) => {
          const isSelected = id === selectedId;
          const Icon = isLocal ? Laptop : Server;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelect(id)}
              className={cn(
                "flex h-7 min-w-fit flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 font-medium transition-colors",
                isSelected ? "bg-segment text-foreground shadow-raised" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="size-3.5" />
              {name}
              {isHostOffline(state) && <span className="font-normal">Offline</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
