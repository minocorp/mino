import { isHostOffline } from "@mino/client";

import { bridgeSync, rpc } from "@/shared/api/bridge";
import { showError } from "@/shared/lib/toast";
import { closeOverlay, openOverlay } from "@/shared/model/overlay";
import { minoStore } from "@/shared/model/store";

export async function addProject(host: string, path: string): Promise<boolean> {
  try {
    const project = await rpc(host, "projects/add", { path });
    minoStore.getState().startBeside(host, project.id);
    return true;
  } catch (error) {
    showError(error);
    return false;
  }
}

export async function pickLocalProject(): Promise<boolean> {
  const path = await bridgeSync().pickFolder();
  return path ? addProject("local", path) : false;
}

export async function requestProject(): Promise<void> {
  closeOverlay();
  const { hosts } = minoStore.getState();
  const [only] = hosts;
  if (hosts.length === 1 && only.isLocal && !isHostOffline(only.state)) {
    await pickLocalProject();
    return;
  }
  openOverlay({ kind: "addProject" });
}
