import { useEffect, useState } from "react";

import { bridgeSync } from "@/client/bridge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/status";
import { showError } from "@/state/toasts";
import { useUpdate } from "@/state/updates";
import type { UpdateState } from "../../../main/updates";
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
        <Button variant="primary" onClick={() => void bridgeSync().installUpdate()}>
          Restart to Update
        </Button>
      ) : (
        <Button
          variant="secondary"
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
