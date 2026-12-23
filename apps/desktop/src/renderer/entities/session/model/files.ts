import { create } from "zustand";
import type { InboxItem } from "@mino/client";
import type { FileList } from "@mino/proto";
import { sessionKey } from "@mino/state";

import { rpc } from "@/shared/api/bridge";

interface FilesState {
  loaded: { key: string; list: FileList } | null;
  isFilterWanted: boolean;
}

export const useFiles = create<FilesState>(() => ({ loaded: null, isFilterWanted: false }));

let latestLoad = 0;

function keyFor({ host, session }: InboxItem): string {
  return sessionKey(host, session.id);
}

function selectList({ loaded }: FilesState, item: InboxItem): FileList | null {
  return loaded?.key === keyFor(item) ? loaded.list : null;
}

export function loadedFileList(item: InboxItem): FileList | null {
  return selectList(useFiles.getState(), item);
}

export function useFileList(item: InboxItem): FileList | null {
  return useFiles((state) => selectList(state, item));
}

export async function loadFileList(item: InboxItem): Promise<FileList> {
  const load = ++latestLoad;
  const list = await rpc(item.host, "files/list", { root: { kind: "session", id: item.session.id } });
  if (load === latestLoad) useFiles.setState({ loaded: { key: keyFor(item), list } });
  return list;
}

export function setFilterWanted(isFilterWanted: boolean): void {
  useFiles.setState({ isFilterWanted });
}
