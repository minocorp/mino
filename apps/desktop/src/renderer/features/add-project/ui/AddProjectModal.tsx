import { useState } from "react";
import { isHostOffline, type KnownHost } from "@mino/client";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@mino/ui/components/dialog";
import { OfflineNotice } from "@/entities/host";
import { closeOverlay } from "@/shared/model/overlay";
import { useMino } from "@/shared/model/store";
import { FolderBrowser } from "./FolderBrowser";
import { HostTabs } from "./HostTabs";
import { LocalFolderPicker } from "./LocalFolderPicker";

export function AddProjectModal({ isOpen }: { isOpen: boolean }) {
  return (
    <Dialog open={isOpen} onOpenChange={(next) => !next && closeOverlay()}>
      <DialogContent data-testid="add-project-modal" className="gap-3 overflow-hidden p-0 sm:max-w-125">
        <DialogHeader className="px-5 pt-4">
          <DialogTitle>Add Project</DialogTitle>
        </DialogHeader>
        <AddProject />
      </DialogContent>
    </Dialog>
  );
}

function AddProject() {
  const hosts = useMino((s) => s.hosts);
  const [hostId, setHostId] = useState("local");
  const host = hosts.find((candidate) => candidate.id === hostId) ?? hosts[0] ?? null;

  return (
    <>
      {host && hosts.length > 1 && <HostTabs hosts={hosts} selectedId={host.id} onSelect={setHostId} />}
      <HostFolders key={host?.id} host={host} />
    </>
  );
}

function HostFolders({ host }: { host: KnownHost | null }) {
  if (!host || isHostOffline(host.state)) {
    return (
      <div className="px-5 pb-5">
        <OfflineNotice host={host} />
      </div>
    );
  }
  return host.isLocal ? <LocalFolderPicker /> : <FolderBrowser host={host} />;
}
