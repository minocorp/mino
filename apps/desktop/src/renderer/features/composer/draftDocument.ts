import type { ComposerDraft } from "@mino/state";
import type { Editor, JSONContent } from "@tiptap/react";

export function readText(editor: Editor): string {
  return editor.getText({ blockSeparator: "\n" });
}

export function draftOf(editor: Editor): ComposerDraft {
  return { text: readText(editor), document: editor.getJSON() };
}

function plainDocument(text: string): JSONContent {
  const paragraphs = text.split("\n").map((line) => ({
    type: "paragraph",
    content: line ? [{ type: "text", text: line }] : [],
  }));
  return { type: "doc", content: paragraphs };
}

export function documentOf(draft: ComposerDraft | undefined): JSONContent {
  return draft?.document ?? plainDocument(draft?.text ?? "");
}
