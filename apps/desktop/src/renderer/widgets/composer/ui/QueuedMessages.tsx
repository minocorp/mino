import { Check, Pencil, X } from "lucide-react";
import { type KeyboardEvent, useState } from "react";
import type { Session } from "@mino/proto";
import { sessionKey } from "@mino/state";

import { Button } from "@mino/ui/components/button";
import { giveBackDraft } from "@/entities/draft";
import { rpc } from "@/shared/api/bridge";
import { showError } from "@/shared/lib/toast";
import { IconButton } from "@/shared/ui/IconButton";
import { queuedLabel } from "../lib/queuedLabel";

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

  return queued.map((message) => (
    <QueuedRow key={message.id} host={host} sessionId={id} message={message} onCancel={() => cancel(message.id)} />
  ));
}

function QueuedRow({
  host,
  sessionId,
  message,
  onCancel,
}: {
  host: string;
  sessionId: string;
  message: QueuedMessage;
  onCancel: () => void;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(message.text);
  const [isSaving, setIsSaving] = useState(false);

  const hasAttachments = Boolean(message.attachments?.length);
  const canSave = !isSaving && (draft.trim().length > 0 || hasAttachments);
  const label = queuedLabel(message);

  const startEdit = () => {
    setDraft(message.text);
    setIsEditing(true);
  };

  const cancelEdit = () => {
    setIsEditing(false);
    setDraft(message.text);
  };

  const saveEdit = async () => {
    if (!canSave) return;
    const nextText = draft.trim();
    if (nextText === message.text) {
      setIsEditing(false);
      return;
    }
    setIsSaving(true);
    try {
      await rpc(host, "sessions/queue/edit", {
        id: sessionId,
        queued_id: message.id,
        text: nextText,
        attachments: message.attachments,
      });
      setIsEditing(false);
    } catch (error) {
      showError(error);
    } finally {
      setIsSaving(false);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      void saveEdit();
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      cancelEdit();
    }
  };

  if (isEditing) {
    return (
      <div data-testid="queued-pill" className="flex h-7 items-center gap-1 pr-1 pl-2 @3xs:gap-2">
        <span className="hidden shrink-0 text-xs text-muted-foreground @3xs:inline">Queued</span>
        <input
          autoFocus
          type="text"
          data-testid="input-edit-queued"
          aria-label="Edit queued message"
          value={draft}
          disabled={isSaving}
          placeholder={hasAttachments ? "Add a note…" : "Edit queued message…"}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
          className="h-6 min-w-0 flex-1 rounded-sm bg-background px-1.5 text-sm ring-1 ring-border outline-none focus:ring-ring"
        />
        <IconButton
          label="Save Queued Message"
          size="icon-xs"
          data-testid="btn-save-queued"
          disabled={!canSave}
          onClick={() => void saveEdit()}
        >
          <Check />
        </IconButton>
        <IconButton
          label="Cancel Editing"
          size="icon-xs"
          data-testid="btn-cancel-edit-queued"
          disabled={isSaving}
          onClick={cancelEdit}
        >
          <X />
        </IconButton>
      </div>
    );
  }

  return (
    <div data-testid="queued-pill" className="flex h-7 items-center gap-1 pr-1 pl-2 @3xs:gap-2">
      <span className="hidden shrink-0 text-xs text-muted-foreground @3xs:inline">Queued</span>
      <button
        type="button"
        title={label}
        onClick={startEdit}
        className="min-w-0 flex-1 cursor-text truncate text-left hover:text-foreground"
      >
        {label}
      </button>
      <IconButton label="Edit Queued Message" size="icon-xs" data-testid="btn-edit-queued" onClick={startEdit}>
        <Pencil />
      </IconButton>
      <Button variant="ghost" size="xs" onClick={() => void sendNow(host, sessionId, message)}>
        Send Now
      </Button>
      <IconButton label="Cancel Queued Message" size="icon-xs" onClick={onCancel}>
        <X />
      </IconButton>
    </div>
  );
}
