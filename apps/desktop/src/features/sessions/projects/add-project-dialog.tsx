import { useState } from "react";

import { LOCAL_HOST } from "@mino/client";
import { Button } from "@mino/ui/components/button";
import { Dialog, DialogContent, DialogTitle } from "@mino/ui/components/dialog";
import { cn } from "@mino/ui/lib/utils";

import { OfflineNote } from "../offline-note";
import { useKnownHosts } from "../use-workspace";

import { FolderPicker } from "./folder-picker";

type AddProjectDialogProps = {
  isOpen: boolean;
  onClose: () => void;
  onAdded: () => void;
};

export function AddProjectDialog({ isOpen, onClose, onAdded }: AddProjectDialogProps) {
  const hosts = useKnownHosts();
  const [chosen, setChosen] = useState(LOCAL_HOST);
  const host = hosts.find(({ id }) => id === chosen) ?? hosts[0];

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent showCloseButton={false} className="grid-cols-1 gap-0 overflow-hidden p-0 sm:max-w-124">
        <DialogTitle className="px-5 pt-5 pb-3.5 text-base">Add project</DialogTitle>
        {hosts.length > 1 && (
          <div role="group" aria-label="Host" className="flex flex-wrap gap-1 px-4 pb-3">
            {hosts.map(({ id, name, isOffline }) => (
              <Button
                key={id}
                variant="ghost"
                size="sm"
                aria-pressed={id === host.id}
                disabled={isOffline}
                onClick={() => setChosen(id)}
                className={cn("px-2.5 text-muted-foreground", id === host.id && "bg-accent text-foreground")}
              >
                {name}
                {isOffline && <span className="text-xs font-normal">Offline</span>}
              </Button>
            ))}
          </div>
        )}
        {host.isOffline ? (
          <div className="p-5 pt-0">
            <OfflineNote host={host} />
          </div>
        ) : (
          <FolderPicker key={host.id} host={host} onAdded={onAdded} />
        )}
      </DialogContent>
    </Dialog>
  );
}
