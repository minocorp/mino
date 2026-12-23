import type { KeyboardEvent } from "react";

import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import type { CommentAnchor } from "./diffRows";

export function CommentBox({
  anchor,
  text,
  onChange,
  onSave,
  onCancel,
}: {
  anchor: CommentAnchor;
  text: string;
  onChange: (text: string) => void;
  onSave: (comment: string) => void;
  onCancel: () => void;
}) {
  const comment = text.trim();

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter" && comment) onSave(comment);
    if (event.key === "Escape") onCancel();
  };

  return (
    <div data-testid="inline-comment-box" className="sticky left-0 w-[100cqw] px-3 py-2">
      <div className="surface flex items-center gap-1.5 p-1.5">
        <TextField
          autoFocus
          value={text}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={`Comment on line ${anchor.line}…`}
          aria-label="Review comment"
          className="flex-1"
        />
        <Button onClick={onCancel}>Cancel</Button>
        <Button variant="primary" data-testid="save-inline-comment" disabled={!comment} onClick={() => onSave(comment)}>
          Add
        </Button>
      </div>
    </div>
  );
}
