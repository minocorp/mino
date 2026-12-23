import { Selection } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";

export function focusEnd({ state, view }: Editor): void {
  view.dispatch(state.tr.setSelection(Selection.atEnd(state.doc)).scrollIntoView());
  view.focus();
}
