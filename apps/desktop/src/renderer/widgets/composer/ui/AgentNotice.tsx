import { useState } from "react";
import type { AgentCatalog } from "@mino/proto";

import { Button } from "@mino/ui/components/button";
import { Spinner } from "@mino/ui/components/spinner";
import { AgentMark } from "@/entities/agent";
import { bridgeSync } from "@/shared/api/bridge";

const SETUP_GUIDES: Record<AgentCatalog["agent"], string> = {
  claude: "https://code.claude.com/docs/en/setup",
  codex: "https://developers.openai.com/codex/cli",
  antigravity: "https://antigravity.google/docs/install",
};

export function AgentNotice({ catalogs, onCheck }: { catalogs: AgentCatalog[]; onCheck: () => Promise<void> }) {
  const [isChecking, setIsChecking] = useState(false);

  const check = async () => {
    setIsChecking(true);
    await onCheck();
    setIsChecking(false);
  };

  return (
    <div data-testid="agent-notice" className="surface-raised mb-2 flex flex-col gap-2 py-3 pr-3 pl-4">
      <div className="flex items-center gap-3">
        <span className="flex-1 font-medium">Mino needs Claude Code, Codex, or Antigravity on this computer.</span>
        <Button size="sm" disabled={isChecking} onClick={() => void check()}>
          {isChecking && <Spinner />}
          Check Again
        </Button>
      </div>
      {catalogs.map(({ agent, name, error }) => (
        <div key={agent} className="flex min-w-0 items-center gap-2 text-muted-foreground">
          <AgentMark agent={agent} size={14} />
          <span className="shrink-0 text-foreground">{name}</span>
          <span title={error ?? undefined} className="min-w-0 flex-1 truncate">
            {error}
          </span>
          <Button variant="ghost" size="xs" onClick={() => void bridgeSync().openExternal(SETUP_GUIDES[agent])}>
            Set Up
          </Button>
        </div>
      ))}
    </div>
  );
}
