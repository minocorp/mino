import { ArrowUp, Square } from "lucide-react";

import { Button } from "@mino/ui/components/button";
import { Spinner } from "@mino/ui/components/spinner";
import { bridgeSync } from "@/shared/api/bridge";
import { formatShortcut, formatShortcutKeys } from "@/shared/config/shortcuts";
import { IconButton } from "@/shared/ui/IconButton";
import type { Delivery } from "../api/sendMessage";

const SECOND_CLICK = 2;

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
  const { platform } = bridgeSync();
  if (canStop) {
    return (
      <IconButton
        label="Stop"
        keys={formatShortcut("stop-session", platform)}
        variant="default"
        className="rounded-full bg-foreground text-background hover:bg-foreground/85"
        data-testid="btn-send"
        onClick={({ detail }) => detail < SECOND_CLICK && onStop()}
      >
        <Square className="size-2.5!" fill="currentColor" />
      </IconButton>
    );
  }
  return (
    <>
      {canQueue && (
        <Button variant="ghost" size="sm" data-testid="btn-queue-send" onClick={() => onSubmit("queue")}>
          Queue
          <span className="font-normal text-muted-foreground @max-sm:hidden">
            {formatShortcutKeys("⌥↩", platform)}
          </span>
        </Button>
      )}
      <IconButton
        label="Send"
        keys={formatShortcutKeys("↩", platform)}
        variant="default"
        className="rounded-full disabled:bg-state-selected disabled:text-muted-foreground disabled:opacity-100"
        data-testid="btn-send"
        disabled={!canSend}
        onClick={() => onSubmit("steer")}
      >
        {isSending ? <Spinner /> : <ArrowUp />}
      </IconButton>
    </>
  );
}
