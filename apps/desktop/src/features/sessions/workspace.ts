import {
  LOCAL_HOST,
  Store,
  type Attachment,
  type Draft,
  type Hosts,
  type ModelChoice,
} from "@mino/client";

import { base64Of, pickedFile } from "./composer/draft-files";
import type { Grouping } from "./list/list";
import { CLOSED_PANEL, PANEL_WIDTH, remember, type Panels, type SessionPanel } from "./panel/panel-state";
import { savedDrafts } from "./saved-drafts";
import { storedValue } from "./stored-value";
import { Thumbnails } from "./thumbnails";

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
  content: { kind: "picked"; file: File } | { kind: "uploaded"; host: string; attachment: Attachment };
};

export type ComposerDraft = {
  text: string;
  files: readonly DraftFile[];
  choice: ModelChoice | null;
};

export type System = {
  startDaemon: () => Promise<void>;
  reveal: (path: string) => Promise<void>;
};

export const NEW_SESSION = "new";

const EMPTY_DRAFT: ComposerDraft = { text: "", files: [], choice: null };
const DRAFTS_KEY = "mino-drafts";

export class Workspace {
  readonly hosts: Hosts;
  readonly thumbnails: Thumbnails;
  readonly drafts = storedValue<Readonly<Record<string, ComposerDraft>>>(DRAFTS_KEY, {}, savedDrafts);
  readonly place = storedValue<Place>("mino-place", { host: LOCAL_HOST, project: null });
  readonly choice = storedValue<ModelChoice | null>("mino-model", null);
  readonly grouping = storedValue<Grouping>("mino-grouping", "none");
  readonly panels = storedValue<Panels>("mino-panels", { width: PANEL_WIDTH, sessions: {} });
  readonly system: System;
  readonly #uploads = new Map<string, Promise<Attachment>>();

  constructor(hosts: Hosts, system: System) {
    this.hosts = hosts;
    this.system = system;
    this.thumbnails = new Thumbnails(hosts);
  }

  changePanel(key: string, change: (panel: SessionPanel) => SessionPanel): void {
    this.panels.update((panels) => {
      const current = panels.sessions[key] ?? CLOSED_PANEL;
      const next = change(current);
      return next === current ? panels : { ...panels, sessions: remember(panels.sessions, key, next) };
    });
  }

  resizePanel(width: number): void {
    this.panels.update((panels) => (panels.width === width ? panels : { ...panels, width }));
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

  async attachFiles(key: string, host: string, files: Iterable<File>): Promise<void> {
    const picked = [...files].map(pickedFile);
    this.changeDraft(key, { files: [...this.draft(key).files, ...picked] });
    await Promise.all(
      picked.map((file) =>
        this.upload(host, file).then(
          (attachment) => this.#replaceFile(key, file.key, { ...file, content: { kind: "uploaded", host, attachment } }),
          (error: unknown) => {
            this.removeFile(key, file.key);
            throw error;
          },
        ),
      ),
    );
  }

  removeFile(key: string, file: string): void {
    this.changeDraft(key, { files: this.draft(key).files.filter((known) => known.key !== file) });
  }

  upload(host: string, file: DraftFile): Promise<Attachment> {
    const { content } = file;
    if (content.kind === "uploaded" && content.host === host) {
      return Promise.resolve(content.attachment);
    }
    const id = `${host}/${file.key}`;
    const known = this.#uploads.get(id);
    if (known) {
      return known;
    }
    const data =
      content.kind === "picked"
        ? base64Of(content.file)
        : this.hosts.link(content.host).readUpload(content.attachment.id);
    const uploading = data
      .then((read) => this.hosts.link(host).upload({ name: file.name, media_type: file.mediaType, data: read }))
      .finally(() => this.#uploads.delete(id));
    this.#uploads.set(id, uploading);
    return uploading;
  }

  #replaceFile(key: string, file: string, replacement: DraftFile): void {
    const { files } = this.draft(key);
    if (files.some((known) => known.key === file)) {
      this.changeDraft(key, { files: files.map((known) => (known.key === file ? replacement : known)) });
    }
  }
}

export function keyOf({ host, id }: SessionRef): string {
  return `${host}/${id}`;
}

export function draftFile(host: string, attachment: Attachment): DraftFile {
  const { id, name, media_type } = attachment;
  return { key: id, name, mediaType: media_type, content: { kind: "uploaded", host, attachment } };
}

export function composerDraft(host: string, { text, attachments = [] }: Draft): Pick<ComposerDraft, "text" | "files"> {
  return { text, files: attachments.map((attachment) => draftFile(host, attachment)) };
}
