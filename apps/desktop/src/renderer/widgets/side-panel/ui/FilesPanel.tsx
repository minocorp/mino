import type { InboxItem } from "@mino/client";
import type { PanelTab } from "@mino/state";

import { canViewFiles } from "@/entities/session";
import { ReviewPacket } from "@/features/review";
import { useFilesVersion } from "../model/useFilesVersion";
import { FileBrowser } from "./FileBrowser";
import { FileViewer } from "./FileViewer";

export function FilesPanel({ item, tab, isVisible }: { item: InboxItem; tab: PanelTab; isVisible: boolean }) {
  const version = useFilesVersion(item);
  const spot = tab.fileTrail?.at(-1) ?? null;
  const isActive = isVisible && canViewFiles(item);

  return (
    <div data-testid="files-panel" className="flex min-h-0 flex-1 flex-col bg-background">
      <div className={spot ? "hidden" : "flex min-h-0 flex-1 flex-col"}>
        <FileBrowser item={item} query={tab.fileQuery ?? ""} version={version} isActive={isActive && !spot} />
      </div>
      {spot && <FileViewer key={spot.path} item={item} spot={spot} version={version} isActive={isActive} />}
      {isVisible && <ReviewPacket item={item} />}
    </div>
  );
}
