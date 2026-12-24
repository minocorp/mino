import { Square } from "lucide-react";
import { useState } from "react";

import { rpc } from "@/shared/api/bridge";
import { showError } from "@/shared/lib/toast";
import { IconButton } from "@/shared/ui/IconButton";

export function StopTaskButton({ host, session, task }: { host: string; session: string; task: string }) {
  const [isStopping, setIsStopping] = useState(false);

  const stop = async () => {
    setIsStopping(true);
    try {
      await rpc(host, "sessions/background/stop", { id: session, task });
    } catch (error) {
      showError(error);
      setIsStopping(false);
    }
  };

  return (
    <IconButton
      label="Stop"
      size="icon-xs"
      disabled={isStopping}
      data-testid={`stop-task-${task}`}
      onClick={() => void stop()}
    >
      <Square className="size-2.5!" fill="currentColor" />
    </IconButton>
  );
}
