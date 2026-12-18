import type { ReactNode } from "react";

import { Button } from "@mino/ui/components/button";
import { ErrorBoundary } from "@mino/ui/components/error-boundary";

import type { OutlinedTurn, Piece } from "./outline";

type TurnBoundaryProps = {
  turn: OutlinedTurn;
  children: ReactNode;
};

export function TurnBoundary({ turn, children }: TurnBoundaryProps) {
  return (
    <ErrorBoundary
      fallback={(_, retry) => (
        <div className="flex flex-col gap-3 text-sm select-text">
          {turn.pieces.flatMap(textsOf).map((text, index) => (
            <p key={index} className="whitespace-pre-wrap">
              {text}
            </p>
          ))}
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            This turn is shown as plain text because it could not be displayed.
            <Button size="xs" variant="ghost" onClick={retry}>
              Try again
            </Button>
          </div>
        </div>
      )}
    >
      {children}
    </ErrorBoundary>
  );
}

function textsOf(piece: Piece): string[] {
  switch (piece.kind) {
    case "message":
      return [piece.entry.text];
    case "answer":
    case "text":
      return [piece.text];
    case "work":
      return piece.blocks.flatMap(textsOf);
    case "steps":
    case "stopped":
      return [];
  }
}
