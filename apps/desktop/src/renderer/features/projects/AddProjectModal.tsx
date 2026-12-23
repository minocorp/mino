import { useState } from "react";
import { isHostOffline, type KnownHost } from "@mino/client";

import { OfflineNotice } from "@/components/OfflineNotice";
import { Dialog, DialogHeader } from "@/components/ui/dialog";
import { closeOverlay } from "@/state/overlay";
import { useMino } from "@/state/store";
import { FolderBrowser } from "./FolderBrowser";
import { HostTabs } from "./HostTabs";
import { LocalFolderPicker } from "./LocalFolderPicker";

export function AddProjectModal({ isOpen }: { isOpen: boolean }) {
  return (
    <Dialog open={isOpen} onClose={closeOverlay} testId="add-project-modal" className="max-w-125">
      <DialogHeader title="Add Project" onClose={closeOverlay} />
      <AddProject />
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
