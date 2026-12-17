import type { KnownHost } from "@mino/client";

type OfflineNoteProps = {
  host: KnownHost;
  children?: string;
};

export function OfflineNote({ host, children }: OfflineNoteProps) {
  return (
    <p className="rounded-xl border border-input bg-card px-4 py-3.5 text-sm text-muted-foreground">
      {host.isLocal ? (
        <>
          Mino is not running on this computer. Start it with{" "}
          <code className="font-mono text-xs text-foreground select-text">mino daemon install</code>.
        </>
      ) : (
        `${host.name} is offline. ${children ?? ""}`
      )}
    </p>
  );
}
