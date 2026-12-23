import { AddProjectModal } from "@/features/add-project";
import { DeleteSessionDialog } from "@/features/delete-session";
import { CommandPalette } from "@/features/search";
import { UndoDialog } from "@/features/undo-turn";
import { useOverlay } from "@/shared/model/overlay";
import { SettingsModal } from "@/widgets/settings";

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
