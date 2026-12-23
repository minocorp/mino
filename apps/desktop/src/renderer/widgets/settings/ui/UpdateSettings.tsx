import { useEffect, useState } from "react";

import { Button } from "@mino/ui/components/button";
import { Spinner } from "@mino/ui/components/spinner";
import { useUpdate } from "@/entities/update";
import { bridgeSync } from "@/shared/api/bridge";
import { showError } from "@/shared/lib/toast";
import type { UpdateState } from "../../../../main/updates";
import { SettingField } from "./SettingGroup";

function describe(update: UpdateState): string {
  switch (update.kind) {
    case "unsupported":
      return "Updates itself only when installed";
    case "current":
      return "Up to date";
    case "checking":
      return "Checking for updates…";
    case "downloading":
      return `Downloading ${update.version}…`;
    case "ready":
      return `${update.version} is ready. It installs when you restart or quit.`;
    case "failed":
      return `Could not update: ${update.message}`;
  }
}

export function UpdateSettings() {
  const update = useUpdate((s) => s.update);
  const [version, setVersion] = useState("");
  const isBusy = update.kind === "checking" || update.kind === "downloading";

  useEffect(() => {
    void bridgeSync()
      .diagnostics()
      .then((info) => setVersion(info.version));
  }, []);

  return (
    <SettingField title={`Mino ${version}`} detail={describe(update)}>
      {update.kind === "ready" ? (
        <Button size="sm" onClick={() => void bridgeSync().installUpdate()}>
          Restart to Update
        </Button>
      ) : (
        <Button
          variant="secondary"
          size="sm"
          disabled={isBusy || update.kind === "unsupported"}
          onClick={() => void bridgeSync().checkForUpdates().catch(showError)}
        >
          {isBusy && <Spinner />}
          Check for Updates
        </Button>
      )}
    </SettingField>
  );
}
