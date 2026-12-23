import { useRef } from "react";

import { formatCount } from "@/shared/lib/format";
import { closeOverlay, type UndoRequest } from "@/shared/model/overlay";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { FilePath } from "@/shared/ui/FilePath";
import { undoTurn } from "../api/undoTurn";

export function UndoDialog({ request }: { request: UndoRequest | null }) {
  const shown = useRef(request);
  if (request) shown.current = request;
  const { restored = [], kept = [] } = shown.current?.preview ?? {};

  const confirm = () => {
    closeOverlay();
    if (request) void undoTurn(request.session, request.turn, "everything");
  };

  return (
    <ConfirmDialog
      open={request !== null}
      title="Undo Everything?"
      message={
        restored.length > 0
          ? "This removes the messages from here on and puts these files back. Edits you made while the agent was working go too."
          : "This removes the messages from here on. No files change."
      }
      confirmLabel="Undo"
      onCancel={closeOverlay}
      onConfirm={confirm}
    >
      <Files title={`${formatCount(restored.length, "file")} put back`} paths={restored} />
      <Files title={`${formatCount(kept.length, "file")} kept, edited after the agent`} paths={kept} />
    </ConfirmDialog>
  );
}

function Files({ title, paths }: { title: string; paths: string[] }) {
  if (paths.length === 0) return null;
  return (
    <section className="mt-3">
      <h3 className="text-xs font-medium text-muted-foreground">{title}</h3>
      <ul className="surface mt-1 max-h-36 overflow-y-auto px-2.5 py-1.5">
        {paths.map((path) => (
          <li key={path} className="flex h-6 items-center">
            <FilePath path={path} />
          </li>
        ))}
      </ul>
    </section>
  );
}
