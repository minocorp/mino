import { useState } from "react";

import type { Session, Status } from "@mino/client";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@mino/ui/components/alert-dialog";
import { Button } from "@mino/ui/components/button";
import { Field, FieldContent, FieldDescription, FieldError, FieldTitle } from "@mino/ui/components/field";
import { Spinner } from "@mino/ui/components/spinner";

import { messageOf } from "./message-of";
import type { SettingsSystem } from "./system";

type DaemonFieldProps = {
  status: Status | null;
  sessions: readonly Session[] | null;
  system: SettingsSystem;
};

function describe({ version, is_isolated: isIsolated }: Status): string {
  return isIsolated ? `Running from MINO_HOME, version ${version}` : `Running, version ${version}`;
}

export function DaemonField({ status, sessions, system }: DaemonFieldProps) {
  const [isBusy, setIsBusy] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const working = sessions?.filter((session) => session.status === "working").length ?? 0;

  const run = (action: () => Promise<void>) => {
    setIsConfirming(false);
    setIsBusy(true);
    setFailure(null);
    action()
      .catch((cause: unknown) => setFailure(messageOf(cause)))
      .finally(() => setIsBusy(false));
  };

  const press = () => {
    if (!status) {
      run(system.startDaemon);
    } else if (working > 0) {
      setIsConfirming(true);
    } else {
      run(system.restartDaemon);
    }
  };

  return (
    <Field orientation="horizontal">
      <FieldContent>
        <FieldTitle>Mino</FieldTitle>
        <FieldDescription>{status ? describe(status) : "Not running on this computer"}</FieldDescription>
        {failure && <FieldError>{failure}</FieldError>}
      </FieldContent>
      <Button size="sm" variant="outline" disabled={isBusy} onClick={press}>
        {isBusy && <Spinner data-icon="inline-start" />}
        {status ? "Restart" : "Start"}
      </Button>
      <AlertDialog open={isConfirming} onOpenChange={setIsConfirming}>
        <AlertDialogContent className="sm:max-w-sm">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base">Restart Mino?</AlertDialogTitle>
            <AlertDialogDescription>
              {working === 1 ? "A session is working. Its agent" : `${working} sessions are working. Their agents`} will
              stop.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => run(system.restartDaemon)}>
              Restart
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Field>
  );
}
