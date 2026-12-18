import { useState } from "react";

import { Button } from "@mino/ui/components/button";
import { Field, FieldContent, FieldDescription, FieldError, FieldTitle } from "@mino/ui/components/field";

import { messageOf } from "./message-of";

type ActionFieldProps = {
  title: string;
  description: string;
  action: string;
  onAction: () => Promise<void> | void;
};

export function ActionField({ title, description, action, onAction }: ActionFieldProps) {
  const [failure, setFailure] = useState<string | null>(null);

  const act = () => {
    setFailure(null);
    Promise.resolve(onAction()).catch((cause: unknown) => setFailure(messageOf(cause)));
  };

  return (
    <Field orientation="horizontal">
      <FieldContent>
        <FieldTitle>{title}</FieldTitle>
        <FieldDescription>{description}</FieldDescription>
        {failure && <FieldError>{failure}</FieldError>}
      </FieldContent>
      <Button size="sm" variant="outline" onClick={act}>
        {action}
      </Button>
    </Field>
  );
}
