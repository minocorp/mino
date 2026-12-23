import { useCallback, useEffect, useRef, useState } from "react";
import type { Folder } from "@mino/proto";

import { rpc } from "@/shared/api/bridge";
import { errorMessage } from "@/shared/lib/errors";

export function useFolder(host: string) {
  const [folder, setFolder] = useState<Folder | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const latest = useRef(0);

  const open = useCallback(
    async (path: string | null) => {
      const request = ++latest.current;
      try {
        const listed = await rpc(host, "folders/list", { path });
        if (request !== latest.current) return;
        setFolder(listed);
        setFailure(null);
      } catch (error) {
        if (request === latest.current) setFailure(errorMessage(error));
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
