import type { Editor } from "@tiptap/react";
import { useEffect, useRef } from "react";

import { focusEnd } from "./focusEnd";

const BLOCKING_POPUPS = '[role="dialog"], [role="alertdialog"], [role="menu"]';

function isTextField(element: Element | null): boolean {
  return element instanceof HTMLElement && (element.isContentEditable || element.matches("input, textarea"));
}

export function useTypeAnywhere(editor: Editor, pickDigit: (digit: number) => boolean): void {
  const latestPickDigit = useRef(pickDigit);
  latestPickDigit.current = pickDigit;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return;
      if (isTextField(document.activeElement) || document.querySelector(BLOCKING_POPUPS)) return;
      if (/^[1-9]$/.test(event.key) && latestPickDigit.current(Number(event.key))) {
        event.preventDefault();
        return;
      }
      if (event.key.length === 1 && event.key !== " ") focusEnd(editor);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [editor]);
}
