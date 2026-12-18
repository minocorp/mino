import { useState } from "react";

import { Field, FieldContent, FieldDescription, FieldError, FieldLabel } from "@mino/ui/components/field";
import { Switch } from "@mino/ui/components/switch";

import { messageOf } from "./message-of";

type SettingSwitchProps = {
  id: string;
  label: string;
  description: string;
  isOn: boolean | null;
  error?: string | null;
  onChange: (isOn: boolean) => Promise<unknown>;
};

export function SettingSwitch({ id, label, description, isOn, error, onChange }: SettingSwitchProps) {
  const [isChanging, setIsChanging] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const shown = failure ?? error;

  const change = (isWanted: boolean) => {
    setIsChanging(true);
    setFailure(null);
    onChange(isWanted)
      .catch((cause: unknown) => setFailure(messageOf(cause)))
      .finally(() => setIsChanging(false));
  };

  return (
    <Field orientation="horizontal">
      <FieldContent>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <FieldDescription>{description}</FieldDescription>
        {shown && <FieldError>{shown}</FieldError>}
      </FieldContent>
      <Switch id={id} checked={isOn ?? false} disabled={isOn === null || isChanging} onCheckedChange={change} />
    </Field>
  );
}
