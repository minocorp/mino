import type { ComposerDraft, DraftFile } from "./workspace";

type Drafts = Readonly<Record<string, ComposerDraft>>;

export function savedDrafts(drafts: Drafts): Drafts {
  const kept: Record<string, ComposerDraft> = {};
  for (const [key, draft] of Object.entries(drafts)) {
    const files = draft.files.filter(isUploaded);
    if (draft.text.trim() !== "" || files.length > 0 || draft.choice !== null) {
      kept[key] = { ...draft, files };
    }
  }
  return kept;
}

function isUploaded(file: DraftFile): boolean {
  return file.content.kind === "uploaded";
}
