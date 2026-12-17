import { useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";

import { useDraft, useWorkspace } from "../use-workspace";

import type { Writing } from "./trigger";

export type WritingBox = {
  box: RefObject<HTMLTextAreaElement | null>;
  writing: Writing;
  moveCaret: (caret: number) => void;
  write: (writing: Writing) => void;
};

export function useWriting(draftKey: string): WritingBox {
  const workspace = useWorkspace();
  const { text } = useDraft(draftKey);
  const box = useRef<HTMLTextAreaElement>(null);
  const [caret, setCaret] = useState(text.length);

  const write = (writing: Writing) => {
    flushSync(() => {
      workspace.changeDraft(draftKey, { text: writing.text });
      setCaret(writing.caret);
    });
    box.current?.focus();
    box.current?.setSelectionRange(writing.caret, writing.caret);
  };

  return { box, writing: { text, caret }, moveCaret: setCaret, write };
}
