import { ArrowUp, Square } from "lucide-react";

import { SHORTCUTS } from "@/commands/shortcuts";
import { Button, IconButton } from "@/components/ui/button";
import { Spinner } from "@/components/ui/status";
import type { Delivery } from "./sendMessage";

export function SubmitButtons({
  canSend,
  canStop,
  canQueue,
  isSending,
  onSubmit,
  onStop,
}: {
  canSend: boolean;
  canStop: boolean;
  canQueue: boolean;
  isSending: boolean;
  onSubmit: (delivery: Delivery) => void;
  onStop: () => void;
}) {
  if (canStop) {
    return (
      <IconButton
        label="Stop"
        keys={SHORTCUTS["stop-session"]}
        variant="primary"
        data-testid="btn-send"
        onClick={onStop}
      >
        <Square className="size-2.5!" fill="currentColor" />
      </IconButton>
    );
  }
  return (
    <>
      {canQueue && (
        <Button data-testid="btn-queue-send" onClick={() => onSubmit("queue")}>
          Queue
          <span className="font-normal text-muted-foreground @max-sm:hidden">⌥↩</span>
        </Button>
      )}
      <IconButton
        label="Send"
        keys="↩"
        variant="primary"
        data-testid="btn-send"
        disabled={!canSend}
        onClick={() => onSubmit("steer")}
      >
        {isSending ? <Spinner /> : <ArrowUp />}
      </IconButton>
    </>
  );
}
