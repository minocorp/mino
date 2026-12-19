import type { Transcript } from "@mino/client";

import type { ChangesTab } from "../panel/panel-state";
import type { FoundSession } from "../use-workspace";
import type { SessionRef } from "../workspace";

import { ChangesHeader } from "./changes-header";
import { ReviewFile } from "./review-file";
import { useChanges } from "./use-changes";

type ChangesViewProps = {
  target: SessionRef;
  found: FoundSession;
  transcript: Transcript | null;
  tab: ChangesTab;
  isVisible: boolean;
  onShowAll: () => void;
};

export function ChangesView({ target, found, transcript, tab, isVisible, onShowAll }: ChangesViewProps) {
  const { session, project, host } = found;
  const loaded = useChanges({
    target,
    hostName: host.name,
    turn: tab.turn,
    isActive: isVisible && !host.isOffline,
    transcript,
  });
  const files = loaded?.files ?? [];
  const failure = loaded?.failure ?? null;
  const branch = session.worktree_branch ?? project?.branch ?? null;

  return (
    <>
      <ChangesHeader turn={tab.turn} branch={branch} files={files} onShowAll={onShowAll} />
      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto pb-4">
        {failure !== null && <p className="px-4 py-3 text-sm text-muted-foreground">{failure}</p>}
        {loaded && failure === null && files.length === 0 && (
          <p className="px-4 py-3 text-sm text-muted-foreground">
            {tab.turn === null ? "No uncommitted changes" : "This turn changed no files"}
          </p>
        )}
        {files.map((file, index) => (
          <ReviewFile key={`${tab.turn}/${file.path}`} file={file} path={tab.path} isFirst={index === 0} />
        ))}
      </div>
    </>
  );
}
