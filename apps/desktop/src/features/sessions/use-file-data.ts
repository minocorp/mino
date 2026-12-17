import { useEffect, useState } from "react";

import { useWorkspace } from "./use-workspace";
import type { DraftFile } from "./workspace";

export function useFileData(host: string, { content }: DraftFile): string | null {
  const { hosts } = useWorkspace();
  const [loaded, setLoaded] = useState<string | null>(null);
  const uploaded = content.kind === "uploaded" ? content.attachment.id : null;

  useEffect(() => {
    if (uploaded === null) {
      return;
    }
    let isCurrent = true;
    hosts
      .link(host)
      .readUpload(uploaded)
      .then((data) => isCurrent && setLoaded(data))
      .catch(() => undefined);
    return () => {
      isCurrent = false;
    };
  }, [hosts, host, uploaded]);

  return content.kind === "picked" ? content.data : loaded;
}
