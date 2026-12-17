import { useState, type ReactNode } from "react";

import type { Checkout } from "@mino/client";

import { OfflineNote } from "../offline-note";
import { useKnownHosts, useStore, useWorkspace } from "../use-workspace";
import type { Place, SessionRef } from "../workspace";

import { BranchMenu } from "./branch-menu";
import { HostMenu } from "./host-menu";
import { resolvePlace } from "./places";
import { ProjectMenu } from "./project-menu";
import { StartComposer } from "./start-composer";

const CURRENT: Checkout = { kind: "current" };

type NewSessionScreenProps = {
  leading: ReactNode;
  onStart: (session: SessionRef) => void;
  onAddProject: () => void;
};

export function NewSessionScreen({ leading, onStart, onAddProject }: NewSessionScreenProps) {
  const { place: stored } = useWorkspace();
  const hosts = useKnownHosts();
  const place = resolvePlace(hosts, useStore(stored));
  const [chosen, setChosen] = useState<{ project?: string; checkout: Checkout }>({ checkout: CURRENT });

  if (!place) {
    return null;
  }

  const { host, project } = place;
  const checkout = chosen.project === project?.id ? chosen.checkout : CURRENT;
  const choosePlace = (next: Place) => stored.set(next);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header data-tauri-drag-region className="flex h-12 shrink-0 items-center px-5">
        {leading}
      </header>
      <div className="mx-auto flex w-full max-w-186 flex-1 flex-col justify-center px-6 pb-12">
        {host.isOffline ? (
          <OfflineNote host={host} />
        ) : (
          <StartComposer key={`${host.id}/${project?.id}`} place={place} checkout={checkout} onStart={onStart} />
        )}
        <div className="flex h-11 items-end gap-1 px-1.5">
          {!host.isOffline && (
            <>
              <ProjectMenu hosts={hosts} chosen={place} onChoose={choosePlace} onAdd={onAddProject} />
              {hosts.length > 1 && <HostMenu hosts={hosts} chosen={place} onChoose={choosePlace} />}
              {project?.branch && (
                <BranchMenu
                  key={project.id}
                  host={host}
                  project={project.id}
                  current={project.branch}
                  checkout={checkout}
                  onChoose={(next) => setChosen({ project: project.id, checkout: next })}
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
