import type { Editor } from "@tiptap/react";
import { useEffect, useRef } from "react";

import { focusEnd } from "./focusEnd";

const BLOCKING_POPUPS = '[role="dialog"], [role="alertdialog"], [role="menu"]';

function isTextField(element: Element | null): boolean {
  return element instanceof HTMLElement && (element.isContentEditable || element.matches("input, textarea"));
}

interface Handlers {
  pickDigit: (digit: number) => boolean;
  unpickDigit: () => void;
  confirm: () => boolean;
}

export function useTypeAnywhere(editor: Editor, handlers: Handlers): void {
  const latest = useRef(handlers);
  latest.current = handlers;
  const typedDigit = useRef("");

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return;
      if (isTextField(document.activeElement) || document.querySelector(BLOCKING_POPUPS)) {
        typedDigit.current = "";
        return;
      }
      if (event.key === "Enter" && typedDigit.current && latest.current.confirm()) {
        typedDigit.current = "";
        event.preventDefault();
        return;
      }
      if (/^[1-9]$/.test(event.key) && latest.current.pickDigit(Number(event.key))) {
        typedDigit.current = event.key;
        event.preventDefault();
        return;
      }
      if (event.key.length !== 1) return;
      if (typedDigit.current) {
        event.preventDefault();
        editor.commands.insertContent({ type: "text", text: typedDigit.current + event.key });
        typedDigit.current = "";
        latest.current.unpickDigit();
        focusEnd(editor);
        return;
      }
      if (event.key !== " ") focusEnd(editor);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [editor]);
}
