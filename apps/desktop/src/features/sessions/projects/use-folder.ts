import { useEffect, useState } from "react";

import type { Folder } from "@mino/client";

import { messageOf } from "../format";
import { useWorkspace } from "../use-workspace";

export type FolderBrowser = {
  folder: Folder | null;
  failure: string | null;
  open: (path?: string) => Promise<void>;
  create: (name: string) => Promise<void>;
};

export function useFolder(host: string): FolderBrowser {
  const { hosts } = useWorkspace();
  const [folder, setFolder] = useState<Folder | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const show = async (loading: Promise<Folder>) => {
    try {
      setFolder(await loading);
      setFailure(null);
    } catch (error) {
      setFailure(messageOf(error));
    }
  };

  const open = (path?: string) => show(hosts.link(host).folder(path));

  const create = async (name: string) => {
    if (folder) {
      await show(hosts.link(host).createFolder(folder.path, name));
    }
  };

  useEffect(() => {
    void open();
  }, [host]);

  return { folder, failure, open, create };
}
