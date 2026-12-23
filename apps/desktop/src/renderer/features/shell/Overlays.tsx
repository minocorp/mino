import { AddProjectModal } from "@/features/projects/AddProjectModal";
import { CommandPalette } from "@/features/search/CommandPalette";
import { DeleteSessionDialog } from "@/features/session/DeleteSessionDialog";
import { UndoDialog } from "@/features/session/UndoDialog";
import { SettingsModal } from "@/features/settings/SettingsModal";
import { useOverlay } from "@/state/overlay";

export function Overlays() {
  const overlay = useOverlay((s) => s.overlay);
  return (
    <>
      <CommandPalette isOpen={overlay?.kind === "search"} />
      <AddProjectModal isOpen={overlay?.kind === "addProject"} />
      <SettingsModal openTab={overlay?.kind === "settings" ? overlay.tab : null} />
      <DeleteSessionDialog item={overlay?.kind === "deleteSession" ? overlay.item : null} />
      <UndoDialog request={overlay?.kind === "undoTurn" ? overlay.request : null} />
    </>
  );
}
