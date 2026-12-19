import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@mino/ui/components/dialog";
import { Kbd, KbdGroup } from "@mino/ui/components/kbd";
import { hotkeyLabel } from "@mino/ui/lib/hotkey";

const SHORTCUTS: readonly { label: string; keys: readonly string[] }[] = [
  { label: "New session", keys: [hotkeyLabel("n")] },
  { label: "Search sessions", keys: [hotkeyLabel("k")] },
  { label: "Move through search results", keys: ["↑", "↓"] },
  { label: "Show or hide the sidebar", keys: [hotkeyLabel("b")] },
  { label: "Show or hide the panel", keys: [hotkeyLabel("j")] },
  { label: "New terminal", keys: [hotkeyLabel("t")] },
  { label: "Send", keys: ["Enter"] },
  { label: "New line", keys: ["Shift", "Enter"] },
  { label: "Stop the agent", keys: [hotkeyLabel(".")] },
  { label: "Settings", keys: [hotkeyLabel(",")] },
  { label: "Keyboard shortcuts", keys: [hotkeyLabel("/")] },
];

type ShortcutsDialogProps = {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
};

export function ShortcutsDialog({ isOpen, onOpenChange }: ShortcutsDialogProps) {
  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-base">Keyboard shortcuts</DialogTitle>
        </DialogHeader>
        <dl className="flex flex-col gap-2.5 text-sm">
          {SHORTCUTS.map(({ label, keys }) => (
            <div key={label} className="flex items-center justify-between gap-4">
              <dt>{label}</dt>
              <dd>
                <KbdGroup>
                  {keys.map((key) => (
                    <Kbd key={key}>{key}</Kbd>
                  ))}
                </KbdGroup>
              </dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}
