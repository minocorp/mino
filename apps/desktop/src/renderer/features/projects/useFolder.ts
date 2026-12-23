import type { Folder } from "@mino/proto";
import { useCallback, useEffect, useState } from "react";

import { rpc } from "@/client/bridge";
import { errorMessage } from "@/lib/errors";

export function useFolder(host: string) {
  const [folder, setFolder] = useState<Folder | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const open = useCallback(
    async (path: string | null) => {
      try {
        setFolder(await rpc(host, "folders/list", { path }));
        setFailure(null);
      } catch (error) {
        setFailure(errorMessage(error));
      }
    },
    [host],
  );

  const create = async (parent: string, name: string) => {
    try {
      const created = await rpc(host, "folders/create", { parent, name });
      await open(created.path);
    } catch (error) {
      setFailure(errorMessage(error));
    }
  };

  useEffect(() => {
    void open(null);
  }, [open]);

  return { folder, failure, open, create };
}
