import type { Project } from "@mino/proto";

import { rpc } from "@/shared/api/bridge";
import { showError, showToast } from "@/shared/lib/toast";

export async function removeProject(host: string, { id, name, path }: Project): Promise<void> {
  try {
    await rpc(host, "projects/remove", { id });
    showToast({
      title: `Removed “${name}”`,
      detail: "The folder stays on disk.",
      action: { label: "Undo", run: () => void rpc(host, "projects/add", { path }).catch(showError) },
    });
  } catch (error) {
    showError(error);
  }
}
