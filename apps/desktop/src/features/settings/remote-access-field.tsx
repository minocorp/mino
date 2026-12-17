import { useState } from "react";

import { LOCAL_HOST, type Hosts, type TailscaleStatus } from "@mino/client";
import { Field, FieldContent, FieldDescription, FieldError, FieldLabel } from "@mino/ui/components/field";
import { Switch } from "@mino/ui/components/switch";

const FIELD_ID = "remote-access";

type RemoteAccessFieldProps = {
  hosts: Hosts;
  tailscale: TailscaleStatus | null;
};

export function RemoteAccessField({ hosts, tailscale }: RemoteAccessFieldProps) {
  const [isChanging, setIsChanging] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const isOn = tailscale !== null && tailscale.state !== "off";
  const error = failure ?? tailscale?.error;

  const change = async (isWanted: boolean) => {
    const link = hosts.link(LOCAL_HOST);
    setIsChanging(true);
    setFailure(null);
    try {
      await (isWanted ? link.enableTailscale() : link.disableTailscale());
    } catch (cause) {
      setFailure(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setIsChanging(false);
    }
  };

  return (
    <Field orientation="horizontal">
      <FieldContent>
        <FieldLabel htmlFor={FIELD_ID}>Use this computer from your other machines</FieldLabel>
        <FieldDescription>
          {tailscale
            ? "Machines signed in to your Tailscale account can open and start sessions here."
            : "Mino is not running on this computer."}
        </FieldDescription>
        {error && <FieldError>{error}</FieldError>}
      </FieldContent>
      <Switch
        id={FIELD_ID}
        checked={isOn}
        disabled={tailscale === null || isChanging}
        onCheckedChange={(isWanted) => void change(isWanted)}
      />
    </Field>
  );
}
