import { ChevronLeft, ChevronRight, Folder, Laptop, Plus, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { isHostOffline } from "@mino/client";
import type { Folder as FolderInfo } from "@mino/proto";

import { bridgeSync } from "../../client/bridge";
import { cn, fileName } from "../../lib/utils";
import { minoStore, useMino } from "../../state/useStore";
import { Button, IconButton } from "../../components/ui/button";
import { ModalOverlay } from "../../components/ui/dialog";
import { OfflineNote } from "../new-session/PlaceBar";

export function AddProjectModal({
  open,
  onClose,
  onStartLocal,
  onToast,
}: {
  open: boolean;
  onClose: () => void;
  onStartLocal: () => void;
  onToast: (title: string, detail?: string, tone?: "default" | "error") => void;
}) {
  const hosts = useMino((s) => s.hosts);
  const [hostId, setHostId] = useState("local");
  const [folder, setFolder] = useState<FolderInfo | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [isNaming, setIsNaming] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [isDragOver, setIsDragOver] = useState(false);

  useEffect(() => {
    if (hosts.length > 0 && !hosts.some((h) => h.id === hostId)) {
      setHostId(hosts[0].id);
    }
  }, [hosts, hostId]);

  const selectedHost = hosts.find((h) => h.id === hostId) ?? hosts[0] ?? null;
  const hostOffline = selectedHost ? isHostOffline(selectedHost.state) : true;

  const loadFolder = async (targetPath?: string) => {
    setIsNaming(false);
    setQuery("");
    try {
      const info = await bridgeSync().rpc(hostId, "folders/list", { path: targetPath ?? null });
      setFolder(info);
      setFailure(null);
    } catch (err) {
      setFailure(String(err));
    }
  };

  useEffect(() => {
    if (open && selectedHost && !selectedHost.isLocal && !hostOffline) {
      void loadFolder();
    }
  }, [open, hostId, selectedHost?.isLocal, hostOffline]);

  const filteredFolders = useMemo(() => {
    const all = folder?.folders ?? [];
    const q = query.trim();
    if (!q || q.startsWith("/") || q.startsWith("~")) return all;
    return all.filter((f) => f.name.toLowerCase().includes(q.toLowerCase()));
  }, [folder, query]);

  const isAdded = (targetPath: string) => Boolean(selectedHost?.projects.some((p) => p.path === targetPath));

  const addPath = async (targetPath: string) => {
    try {
      const project = await bridgeSync().rpc(hostId, "projects/add", { path: targetPath });
      minoStore.getState().setPlace({ host: hostId, project: project.id });
      minoStore.getState().navigate({ kind: "newSession" });
      onClose();
    } catch (err) {
      onToast(String(err), undefined, "error");
    }
  };

  const handlePickLocal = async () => {
    const picked = await bridgeSync().pickFolder();
    if (picked) await addPath(picked);
  };

  const handleCreateFolder = async () => {
    const name = newFolderName.trim();
    if (!folder || !name) return;
    try {
      const made = await bridgeSync().rpc(hostId, "folders/create", { parent: folder.path, name });
      setNewFolderName("");
      await loadFolder(made.path);
    } catch (err) {
      setFailure(String(err));
    }
  };

  const canAddCurrent = Boolean(folder && !folder.is_home && !isAdded(folder.path));
  const addCurrentLabel = !folder || folder.is_home
    ? "Choose a Folder"
    : isAdded(folder.path)
      ? "Already Added"
      : `Add ${fileName(folder.path)}`;

  return (
    <ModalOverlay open={open} onClose={onClose} testId="add-project-modal">
      <div className="w-full max-w-[500px] rounded-[12px] overflow-hidden bg-popover border border-border shadow-[0_12px_28px_rgba(0,0,0,0.34)]">
        {/* Header */}
        <div className="px-5 pt-4 pb-3 flex items-center justify-between">
          <h2 className="text-[16px] leading-[24px] font-medium text-foreground">Add Project</h2>
          <IconButton label="Cancel" onClick={onClose}>
            <X size={13.5} />
          </IconButton>
        </div>

        {/* Host Tabs (only when >1 hosts) */}
        {hosts.length > 1 && (
          <div className="px-5 pb-[14px]">
            <div className="p-[3px] rounded-lg bg-background border border-border flex items-center gap-[3px] overflow-x-auto mino-scroll-none">
              {hosts.map((h) => {
                const selected = h.id === hostId;
                const offline = isHostOffline(h.state);
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => setHostId(h.id)}
                    className={cn(
                      "h-[30px] px-3 rounded-md flex items-center justify-center gap-[6px] text-[14px] transition-colors duration-100 cursor-pointer shrink-0",
                      hosts.length <= 3 && "flex-1",
                      selected
                        ? "bg-accent text-foreground font-medium"
                        : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                      offline && "opacity-45",
                    )}
                  >
                    {h.isLocal ? (
                      <Laptop size={12} />
                    ) : (
                      <span
                        className={cn(
                          "w-[5.5px] h-[5.5px] rounded-full",
                          offline ? "bg-muted-foreground" : "bg-success",
                        )}
                      />
                    )}
                    <span className="truncate">{h.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Body */}
        {hostOffline ? (
          <div className="px-5 pb-5">
            <OfflineNote host={selectedHost} onStartLocal={onStartLocal} />
          </div>
        ) : selectedHost?.isLocal ? (
          <div className="px-5 pb-5">
            <button
              type="button"
              onClick={() => void handlePickLocal()}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragOver(true);
              }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragOver(false);
                const file = e.dataTransfer.files[0] as (File & { path?: string }) | undefined;
                if (file?.path) void addPath(file.path);
              }}
              className={cn(
                "w-full h-[112px] rounded-[10px] border border-dashed flex flex-col items-center justify-center gap-[6px] transition-colors duration-100 cursor-pointer",
                isDragOver ? "bg-accent border-foreground/40" : "bg-card border-input hover:bg-accent/40",
              )}
            >
              <span className="flex items-center gap-2 font-medium text-foreground">
                <Plus size={13.5} />
                <span>Choose in Finder…</span>
              </span>
              <span className="text-[12px] text-muted-foreground">or drop a folder here</span>
            </button>
          </div>
        ) : (
          <div>
            {/* RemotePathBar */}
            <div className="px-5 pb-[10px]">
              <div className="h-[34px] px-2 rounded-lg bg-background border border-input flex items-center gap-[6px]">
                {folder?.parent && (
                  <IconButton label="Parent folder" side={22} onClick={() => void loadFolder(folder.parent ?? undefined)}>
                    <ChevronLeft size={13} />
                  </IconButton>
                )}
                {folder?.label && (
                  <>
                    <span title={folder.path} className="text-[12px] text-muted-foreground truncate max-w-[160px]">
                      {folder.label}
                    </span>
                    <span className="text-[12px] text-muted-foreground/45">/</span>
                  </>
                )}
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                      const t = query.trim();
                      if (t.startsWith("/") || t.startsWith("~")) void loadFolder(t);
                    }
                  }}
                  placeholder="Filter or enter path…"
                  className="flex-1 bg-transparent outline-none text-[13px] text-foreground placeholder:text-muted-foreground"
                />
              </div>
            </div>

            {isNaming && (
              <div className="px-5 pb-2">
                <input
                  type="text"
                  autoFocus
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing) void handleCreateFolder();
                    if (e.key === "Escape") setIsNaming(false);
                  }}
                  placeholder="New folder name…"
                  className="w-full h-[32px] px-[10px] rounded-md bg-background border border-input text-[13px] text-foreground outline-none"
                />
              </div>
            )}

            {/* RemoteFolderList */}
            <div className="h-[220px] overflow-y-auto mino-scroll px-3 pb-2 flex flex-col gap-[1px]">
              {failure && <div className="px-2 py-2 text-[13px] text-destructive">{failure}</div>}
              {filteredFolders.map((sub) => {
                const added = isAdded(sub.path);
                return (
                  <div
                    key={sub.path}
                    className="group/rf relative h-[32px] rounded-md flex items-center hover:bg-accent/60 transition-colors duration-100"
                  >
                    <button
                      type="button"
                      onClick={() => void loadFolder(sub.path)}
                      className="flex-1 min-w-0 h-full px-2 flex items-center gap-2 text-left cursor-pointer"
                    >
                      <Folder size={13.5} className="text-muted-foreground shrink-0" />
                      <span className="truncate text-[14px] text-foreground">{sub.name}</span>
                      {sub.is_git && (
                        <span className="px-[6px] py-[1px] rounded-sm bg-muted text-[11px] text-muted-foreground shrink-0">
                          Git
                        </span>
                      )}
                      <span className="flex-1" />
                      {added ? (
                        <span className="text-[12px] text-muted-foreground shrink-0">Added</span>
                      ) : (
                        <ChevronRight size={11} className="text-muted-foreground shrink-0 group-hover/rf:opacity-0" />
                      )}
                    </button>
                    {!added && (
                      <div className="absolute right-2 opacity-0 group-hover/rf:opacity-100 transition-opacity duration-100">
                        <Button variant="inverted" size="xs" onClick={() => void addPath(sub.path)}>
                          Add
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
              {!failure && filteredFolders.length === 0 && (
                <div className="px-2 py-2 text-[13px] text-muted-foreground">No folders</div>
              )}
            </div>

            {/* Footer */}
            <div className="px-4 py-3 bg-sidebar border-t border-border flex items-center justify-between gap-2">
              <Button variant="ghost" size="compact" disabled={!folder} onClick={() => setIsNaming(true)}>
                New Folder
              </Button>
              <Button
                variant="inverted"
                size="compact"
                disabled={!canAddCurrent}
                onClick={() => {
                  if (folder) void addPath(folder.path);
                }}
              >
                {addCurrentLabel}
              </Button>
            </div>
          </div>
        )}
      </div>
    </ModalOverlay>
  );
}
