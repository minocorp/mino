import { useState } from "react";
import type { KnownHost } from "@mino/client";

import { Button } from "@mino/ui/components/button";
import { Spinner } from "@mino/ui/components/spinner";
import { bridgeSync } from "@/shared/api/bridge";
import { showError } from "@/shared/lib/toast";

export function OfflineNotice({ host, detail }: { host: KnownHost | null; detail?: string }) {
  return (
    <div className="surface-raised flex min-h-13 items-center gap-3 py-2.5 pr-3 pl-4 text-muted-foreground">
      {!host || host.isLocal ? (
        <>
          <span className="flex-1">The local daemon is not running.</span>
          <StartButton />
        </>
      ) : (
        <span>
          {host.name} is offline.{detail && ` ${detail}`}
        </span>
      )}
    </div>
  );
}

function StartButton() {
  const [isStarting, setIsStarting] = useState(false);

  const start = async () => {
    setIsStarting(true);
    await bridgeSync().startLocalDaemon().catch(showError);
    setIsStarting(false);
  };

  return (
    <Button size="sm" disabled={isStarting} onClick={() => void start()}>
      {isStarting && <Spinner />}
      Start
    </Button>
  );
}
