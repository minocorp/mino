import { Button } from "@mino/ui/components/button";

export function CrashScreen() {
  return (
    <div data-tauri-drag-region className="flex h-svh flex-col items-center justify-center gap-4 bg-background p-6 text-center">
      <div className="flex max-w-sm flex-col gap-2">
        <h1 className="text-base font-medium">Mino ran into a problem</h1>
        <p className="text-sm text-muted-foreground">
          Your sessions keep running on their machines. Reload to pick up where you left off.
        </p>
      </div>
      <Button onClick={() => location.reload()}>Reload</Button>
    </div>
  );
}
