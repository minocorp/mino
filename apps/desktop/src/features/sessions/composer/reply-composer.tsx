import { useMessageScroller } from "@mino/ui/components/message-scroller";
import { useHotkey } from "@mino/ui/hooks/use-hotkey";

import { notifyError } from "../notify-error";
import { useWorkspace, type FoundSession } from "../use-workspace";
import { composerDraft, keyOf, type SessionRef } from "../workspace";

import { Composer } from "./composer";
import { useSessionModel } from "./use-session-model";

type ReplyComposerProps = {
  target: SessionRef;
  found: FoundSession;
};

export function ReplyComposer({ target, found }: ReplyComposerProps) {
  const workspace = useWorkspace();
  const { scrollToEnd } = useMessageScroller();
  const model = useSessionModel(target, found);
  const key = keyOf(target);

  const send = async () => {
    const link = workspace.hosts.link(target.host);
    const taken = workspace.takeDraft(key);
    const { model: id, effort } = model.choice;
    try {
      const attachments = await Promise.all(taken.files.map((file) => workspace.upload(target.host, file)));
      await link.send({ id: target.id, text: taken.text.trim(), attachments, model: id, effort });
      workspace.changeDraft(key, { choice: null });
      scrollToEnd();
    } catch (error) {
      workspace.returnDraft(key, taken);
      notifyError(error);
    }
  };

  const stop = () => {
    workspace.hosts
      .link(target.host)
      .stopSession(target.id)
      .then((unread) => workspace.returnDraft(key, composerDraft(target.host, unread)))
      .catch(notifyError);
  };

  const isWorking = found.session.status === "working";
  useHotkey(".", isWorking ? stop : null);

  return (
    <Composer
      draftKey={key}
      purpose="message"
      placeholder="Reply"
      host={target.host}
      filesRoot={found.project && { kind: "session", id: target.id }}
      onSubmit={() => void send()}
      onStop={isWorking ? stop : undefined}
      {...model}
    />
  );
}
