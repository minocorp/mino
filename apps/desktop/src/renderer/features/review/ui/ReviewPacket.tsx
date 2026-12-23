import { X } from "lucide-react";
import type { InboxItem } from "@mino/client";
import { formatReviewPacket, type InlineReviewComment } from "@mino/state";

import { Button } from "@mino/ui/components/button";
import { keyOf } from "@/entities/session";
import { rpc } from "@/shared/api/bridge";
import { formatCount } from "@/shared/lib/format";
import { fileName } from "@/shared/lib/path";
import { showError, showToast } from "@/shared/lib/toast";
import { minoStore, useMino } from "@/shared/model/store";
import { IconButton } from "@/shared/ui/IconButton";

const NO_COMMENTS: InlineReviewComment[] = [];

async function sendReview({ host, session }: InboxItem, comments: InlineReviewComment[]): Promise<void> {
  const { id, model, effort } = session;
  await rpc(host, "sessions/send", { id, model, effort, delivery: "steer", text: formatReviewPacket(comments) });
}

export function ReviewPacket({ item }: { item: InboxItem }) {
  const key = keyOf(item);
  const comments = useMino((s) => s.reviewComments[key]) ?? NO_COMMENTS;
  if (comments.length === 0) return null;

  const send = async () => {
    try {
      await sendReview(item, comments);
      minoStore.getState().clearReviewComments(key);
      showToast({ title: "Review sent" });
    } catch (error) {
      showError(error);
    }
  };

  return (
    <div data-testid="review-packet-bar" className="shrink-0 border-t border-border">
      <div className="flex max-h-36 flex-col overflow-y-auto px-1.5 pt-1.5">
        {comments.map(({ id, file, line, text }) => (
          <div
            key={id}
            className="group/comment flex items-start gap-2 rounded-md py-1.5 pr-1.5 pl-2 hover:bg-state-hover"
          >
            <div className="min-w-0 flex-1">
              <div title={file} className="truncate font-mono text-2xs text-muted-foreground">
                {fileName(file)}:{line}
              </div>
              <div className="mt-0.5 break-words select-text">{text}</div>
            </div>
            <IconButton
              label="Remove comment"
              size="icon-xs"
              onClick={() => minoStore.getState().removeReviewComment(key, id)}
              className="opacity-0 group-hover/comment:opacity-100 focus-visible:opacity-100"
            >
              <X />
            </IconButton>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between py-2 pr-2.5 pl-3.5">
        <span className="text-muted-foreground">{formatCount(comments.length, "comment")}</span>
        <Button size="sm" data-testid="send-review-packet" onClick={() => void send()}>
          Send Review
        </Button>
      </div>
    </div>
  );
}
