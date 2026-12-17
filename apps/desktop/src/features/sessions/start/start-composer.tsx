import { useState } from "react";

import type { Checkout } from "@mino/client";

import { Composer } from "../composer/composer";
import { uploadFiles } from "../composer/draft-files";
import { startingChoice } from "../composer/model-choice";
import { useCatalogs } from "../composer/use-catalogs";
import { notifyError } from "../notify-error";
import { useStore, useWorkspace } from "../use-workspace";
import { NEW_SESSION, type SessionRef } from "../workspace";

import type { ChosenPlace } from "./places";

type StartComposerProps = {
  place: ChosenPlace;
  checkout: Checkout;
  onStart: (session: SessionRef) => void;
};

export function StartComposer({ place: { host, project }, checkout, onStart }: StartComposerProps) {
  const workspace = useWorkspace();
  const [isStarting, setIsStarting] = useState(false);
  const catalogs = useCatalogs(host, project?.id);
  const choice = startingChoice(catalogs, useStore(workspace.choice));

  const start = async () => {
    if (!choice) {
      return;
    }
    setIsStarting(true);
    const link = workspace.hosts.link(host.id);
    const taken = workspace.takeDraft(NEW_SESSION);
    try {
      const attachments = await uploadFiles(link, taken.files);
      const params = { ...choice, text: taken.text.trim(), attachments, project: project?.id, checkout };
      const session = await link.startSession(params);
      onStart({ host: host.id, id: session.id });
    } catch (error) {
      setIsStarting(false);
      workspace.returnDraft(NEW_SESSION, taken);
      notifyError(error);
    }
  };

  return (
    <Composer
      draftKey={NEW_SESSION}
      purpose="message"
      placeholder="What should we work on?"
      host={host.id}
      filesRoot={project && { kind: "project", id: project.id }}
      catalogs={catalogs}
      choice={choice}
      onChoose={(chosen) => workspace.choice.set(chosen)}
      isBusy={isStarting}
      onSubmit={() => void start()}
    />
  );
}
