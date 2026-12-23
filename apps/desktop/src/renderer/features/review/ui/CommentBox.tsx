import type { KeyboardEvent } from "react";

import { Button } from "@mino/ui/components/button";
import { Input } from "@mino/ui/components/input";
import type { CommentAnchor } from "../model/diffRows";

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
        <Input
          autoFocus
          value={text}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={`Comment on line ${anchor.line}…`}
          aria-label="Review comment"
          className="flex-1"
        />
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="sm" data-testid="save-inline-comment" disabled={!comment} onClick={() => onSave(comment)}>
          Add
        </Button>
      </div>
    </div>
  );
}
