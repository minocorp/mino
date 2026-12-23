import { Laptop, Server } from "lucide-react";
import { isHostOffline, type KnownHost } from "@mino/client";

import { Segmented } from "@/shared/ui/Segmented";

export function HostTabs({
  hosts,
  selectedId,
  onSelect,
}: {
  hosts: KnownHost[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const options = hosts.map(({ id, name, isLocal, state }) => ({
    value: id,
    label: (
      <>
        {isLocal ? <Laptop /> : <Server />}
        {name}
        {isHostOffline(state) && <span className="font-normal">Offline</span>}
      </>
    ),
  }));

  return (
    <div className="no-scrollbar overflow-x-auto px-4">
      <Segmented ariaLabel="Computer" value={selectedId} options={options} onChange={onSelect} />
    </div>
  );
}
