import Mention from "@tiptap/extension-mention";
import Placeholder from "@tiptap/extension-placeholder";
import { type Editor, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useEffect, useRef } from "react";

import { minoStore, useMino } from "@/shared/model/store";
import { draggedImageUrl } from "../lib/draggedImage";
import { documentOf, draftOf, readText } from "../lib/draftDocument";

const IME_KEY_CODE = 229;

interface ComposerEditorOptions {
  draftKey: string;
  placeholder: string;
  onKeyDown: (event: KeyboardEvent) => boolean;
  onPasteFiles: (files: File[]) => boolean;
  onDropImage: (url: string) => boolean;
}

export function useComposerEditor(options: ComposerEditorOptions): { editor: Editor; isEmpty: boolean } {
  const { draftKey, placeholder } = options;
  const draft = useMino((s) => s.drafts[draftKey]);
  const latest = useRef(options);
  latest.current = options;

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: false,
        blockquote: false,
        bulletList: false,
        orderedList: false,
        codeBlock: false,
        horizontalRule: false,
      }),
      Placeholder.configure({ placeholder: () => latest.current.placeholder }),
      Mention.configure({
        HTMLAttributes: { class: "mino-mention" },
        renderText: ({ node }) => `@${node.attrs.id}`,
      }),
    ],
    content: documentOf(draft),
    editorProps: {
      attributes: { "data-testid": "composer-editor", "aria-label": "Message" },
      handleKeyDown: (_view, event) => {
        if (event.isComposing || event.keyCode === IME_KEY_CODE) return false;
        const isHandled = latest.current.onKeyDown(event);
        if (isHandled) event.preventDefault();
        return isHandled;
      },
      handlePaste: (_view, event) => {
        const files = [...(event.clipboardData?.files ?? [])];
        return files.length > 0 && latest.current.onPasteFiles(files);
      },
      handleDrop: (_view, event) => {
        const url = draggedImageUrl(event.dataTransfer);
        return url !== null && latest.current.onDropImage(url);
      },
    },
    onUpdate: ({ editor: updated }) => {
      const { setDraft, clearDraft } = minoStore.getState();
      const next = draftOf(updated);
      if (next.text) setDraft(latest.current.draftKey, next);
      else clearDraft(latest.current.draftKey);
    },
  });

  useEffect(() => {
    if (readText(editor) !== (draft?.text ?? "")) editor.commands.setContent(documentOf(draft));
  }, [editor, draft]);

  useEffect(() => {
    editor.view.dispatch(editor.state.tr);
  }, [editor, placeholder]);

  const isEmpty = useEditorState({ editor, selector: (state) => readText(state.editor).trim() === "" });
  return { editor, isEmpty };
}
