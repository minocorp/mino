import { X } from "lucide-react";
import type { Session } from "@mino/proto";
import { sessionKey } from "@mino/state";

import { giveBackDraft } from "@/actions/drafts";
import { rpc } from "@/client/bridge";
import { Button, IconButton } from "@/components/ui/button";
import { showError } from "@/state/toasts";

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
    <div className="mx-4 rounded-t-lg bg-state-hover p-1">
      {queued.map((message) => (
        <div key={message.id} data-testid="queued-pill" className="flex h-7 items-center gap-2 pr-1 pl-2">
          <span className="shrink-0 text-label text-muted-foreground">Queued</span>
          <span className="min-w-0 flex-1 truncate">{message.text}</span>
          <Button size="xs" onClick={() => void sendNow(host, id, message)}>
            Send now
          </Button>
          <IconButton label="Cancel queued message" size="xs" onClick={() => cancel(message.id)}>
            <X />
          </IconButton>
        </div>
      ))}
    </div>
  );
}
