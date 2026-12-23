import { X } from "lucide-react";
import type { Session } from "@mino/proto";
import { sessionKey } from "@mino/state";

import { Button } from "@mino/ui/components/button";
import { giveBackDraft } from "@/entities/draft";
import { rpc } from "@/shared/api/bridge";
import { showError } from "@/shared/lib/toast";
import { IconButton } from "@/shared/ui/IconButton";

type QueuedMessage = NonNullable<Session["queued"]>[number];

async function sendNow(host: string, id: string, message: QueuedMessage): Promise<void> {
  const { id: queued_id, model, effort, text, attachments } = message;
  try {
    await rpc(host, "sessions/queue/cancel", { id, queued_id });
  } catch (error) {
    showError(error);
    return;
  }
  try {
    await rpc(host, "sessions/send", { id, model, effort, delivery: "steer", text, attachments });
  } catch (error) {
    giveBackDraft(sessionKey(host, id), { text, attachments });
    showError(error);
  }
}

export function QueuedMessages({ host, session: { id, queued } }: { host: string; session: Session }) {
  if (!queued?.length) return null;
  const cancel = (queued_id: string) => void rpc(host, "sessions/queue/cancel", { id, queued_id }).catch(showError);

  return (
    <div className="@container mx-4 rounded-t-lg bg-secondary p-1">
      {queued.map((message) => (
        <div key={message.id} data-testid="queued-pill" className="flex h-7 items-center gap-1 pr-1 pl-2 @3xs:gap-2">
          <span className="hidden shrink-0 text-xs text-muted-foreground @3xs:inline">Queued</span>
          <span title={message.text} className="min-w-0 flex-1 truncate">
            {message.text}
          </span>
          <Button variant="ghost" size="xs" onClick={() => void sendNow(host, id, message)}>
            Send Now
          </Button>
          <IconButton label="Cancel Queued Message" size="icon-xs" onClick={() => cancel(message.id)}>
            <X />
          </IconButton>
        </div>
      ))}
    </div>
  );
}
