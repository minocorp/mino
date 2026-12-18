import { useState } from "react";

import type { KnownHost } from "@mino/client";
import { Button } from "@mino/ui/components/button";
import { Spinner } from "@mino/ui/components/spinner";

import { notifyError } from "./notify-error";
import { useWorkspace } from "./use-workspace";

type OfflineNoteProps = {
  host: KnownHost;
  children?: string;
};

export function OfflineNote({ host, children }: OfflineNoteProps) {
  const workspace = useWorkspace();
  const [isStarting, setIsStarting] = useState(false);

  const start = () => {
    setIsStarting(true);
    workspace.system
      .startDaemon()
      .catch(notifyError)
      .finally(() => setIsStarting(false));
  };

  if (!host.isLocal) {
    return (
      <p className="rounded-xl border border-input bg-card px-4 py-3.5 text-sm text-muted-foreground">
        {`${host.name} is offline. ${children ?? ""}`}
      </p>
    );
  }
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-input bg-card py-2.5 pr-2.5 pl-4 text-sm text-muted-foreground">
      Mino is not running on this computer.
      <Button size="sm" variant="outline" disabled={isStarting} onClick={start}>
        {isStarting && <Spinner data-icon="inline-start" />}
        Start
      </Button>
    </div>
  );
}
