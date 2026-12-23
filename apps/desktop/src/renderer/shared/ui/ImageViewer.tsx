import { Dialog, DialogContent, DialogTitle } from "@mino/ui/components/dialog";

export function ImageViewer({ source, name, onClose }: { source: string | null; name: string; onClose: () => void }) {
  return (
    <Dialog open={source !== null} onOpenChange={(next) => !next && onClose()}>
      <DialogContent data-testid="image-viewer" className="w-fit max-w-[90vw] gap-2 p-2 sm:max-w-[90vw]">
        <DialogTitle className="truncate py-1.5 pr-10 pl-2 text-sm font-medium">{name}</DialogTitle>
        {source && <img src={source} alt={name} className="max-h-[80vh] max-w-full rounded-lg object-contain" />}
      </DialogContent>
    </Dialog>
  );
}
