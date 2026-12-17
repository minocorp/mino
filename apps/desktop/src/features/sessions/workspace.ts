import {
  LOCAL_HOST,
  Store,
  type Attachment,
  type Draft,
  type Hosts,
  type ModelChoice,
} from "@mino/client";

import type { Grouping } from "./list/list";
import { storedValue } from "./stored-value";

export type SessionRef = {
  host: string;
  id: string;
};

export type Place = {
  host: string;
  project: string | null;
};

export type DraftFile = {
  key: string;
  name: string;
  mediaType: string;
  content: { kind: "picked"; data: string } | { kind: "uploaded"; attachment: Attachment };
};

export type ComposerDraft = {
  text: string;
  files: readonly DraftFile[];
  choice: ModelChoice | null;
};

export const NEW_SESSION = "new";

const EMPTY_DRAFT: ComposerDraft = { text: "", files: [], choice: null };

export class Workspace {
  readonly hosts: Hosts;
  readonly drafts = new Store<Readonly<Record<string, ComposerDraft>>>({});
  readonly place = storedValue<Place>("mino-place", { host: LOCAL_HOST, project: null });
  readonly choice = storedValue<ModelChoice | null>("mino-model", null);
  readonly grouping = storedValue<Grouping>("mino-grouping", "none");

  constructor(hosts: Hosts) {
    this.hosts = hosts;
  }

  draft(key: string): ComposerDraft {
    return this.drafts.get()[key] ?? EMPTY_DRAFT;
  }

  changeDraft(key: string, change: Partial<ComposerDraft>): void {
    this.drafts.update((drafts) => ({ ...drafts, [key]: { ...this.draft(key), ...change } }));
  }

  takeDraft(key: string): ComposerDraft {
    const draft = this.draft(key);
    this.changeDraft(key, { text: "", files: [] });
    return draft;
  }

  returnDraft(key: string, returned: Pick<ComposerDraft, "text" | "files">): void {
    const { text, files } = this.draft(key);
    this.changeDraft(key, {
      text: [returned.text, text].filter(Boolean).join("\n\n"),
      files: [...returned.files, ...files],
    });
  }
}

export function keyOf({ host, id }: SessionRef): string {
  return `${host}/${id}`;
}

export function draftFile(attachment: Attachment): DraftFile {
  const { id, name, media_type } = attachment;
  return { key: id, name, mediaType: media_type, content: { kind: "uploaded", attachment } };
}

export function composerDraft({ text, attachments = [] }: Draft): Pick<ComposerDraft, "text" | "files"> {
  return { text, files: attachments.map(draftFile) };
}
