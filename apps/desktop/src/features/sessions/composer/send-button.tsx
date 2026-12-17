import { ArrowUpIcon, SquareIcon } from "lucide-react";

import { Button } from "@mino/ui/components/button";
import { Spinner } from "@mino/ui/components/spinner";

type SendButtonProps = {
  canSend: boolean;
  isBusy: boolean;
  onSend: () => void;
  onStop?: () => void;
};

export function SendButton({ canSend, isBusy, onSend, onStop }: SendButtonProps) {
  if (onStop && !canSend) {
    return (
      <Button size="icon-sm" className="rounded-full" aria-label="Stop" title="Stop" onClick={onStop}>
        <SquareIcon className="size-3.5 animate-in fill-current zoom-in-50" />
      </Button>
    );
  }
  return (
    <Button
      size="icon-sm"
      className="rounded-full disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100"
      aria-label="Send"
      title="Send"
      disabled={!canSend}
      onClick={onSend}
    >
      {isBusy ? <Spinner /> : <ArrowUpIcon className="animate-in zoom-in-50" />}
    </Button>
  );
}
