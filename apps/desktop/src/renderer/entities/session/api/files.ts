import type { InboxItem } from "@mino/client";

import { bridgeSync } from "@/shared/api/bridge";
import { parseFileReference } from "@/shared/lib/fileReference";
import { showError } from "@/shared/lib/toast";
import { minoStore } from "@/shared/model/store";
import { findFile, pathInFolder } from "../lib/findFile";
import { canViewFiles, getActiveItem } from "../model/activeItem";
import { loadedFileList, loadFileList, setFilterWanted } from "../model/files";
import { keyOf } from "./sessions";

export function findFiles(): void {
  const item = getActiveItem();
  if (!item || !canViewFiles(item)) return;
  minoStore.getState().showFileList();
  setFilterWanted(true);
}

export function viewFile(path: string): void {
  minoStore.getState().openFile({ path, line: null });
}

export async function openFileReference(reference: string): Promise<void> {
  const item = getActiveItem();
  if (!item || !canViewFiles(item)) return;
  const { path, line } = parseFileReference(reference);

  const known = loadedFileList(item);
  let found = known && findFile(path, known);
  if (!found) {
    const list = await loadFileList(item).catch(() => null);
    found = list && (findFile(path, list) ?? { kind: "file", path: pathInFolder(path, list.folder) });
  }

  const current = getActiveItem();
  if (!current || keyOf(current) !== keyOf(item)) return;
  const { showFileList, openFile } = minoStore.getState();
  if (found?.kind === "list") showFileList(found.query);
  else openFile({ path: found?.path ?? path, line });
}

export function canOpenInEditor({ host, session }: InboxItem): boolean {
  const isLocal = minoStore.getState().hosts.some(({ id, isLocal }) => id === host && isLocal);
  return isLocal && Boolean(session.project);
}

export async function openInEditor(item: InboxItem, path: string): Promise<void> {
  try {
    const { folder } = loadedFileList(item) ?? (await loadFileList(item));
    await bridgeSync().openInEditor(minoStore.getState().externalEditor, `${folder}/${path}`);
  } catch (error) {
    showError(error);
  }
}
