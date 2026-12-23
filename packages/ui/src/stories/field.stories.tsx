import type { Meta, StoryObj } from "@storybook/react-vite";

import { Checkbox } from "@mino/ui/components/checkbox";
import { Field, FieldContent, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@mino/ui/components/field";
import { Input } from "@mino/ui/components/input";
import { Label } from "@mino/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@mino/ui/components/radio-group";
import { Switch } from "@mino/ui/components/switch";

const meta: Meta = { title: "Components/Field" };
export default meta;

export const Form: StoryObj = {
  render: () => (
    <FieldGroup className="w-80">
      <Field>
        <FieldLabel htmlFor="name">Name</FieldLabel>
        <Input id="name" defaultValue="MacBook Pro" />
        <FieldDescription>Shown next to sessions on this computer.</FieldDescription>
      </Field>
      <Field data-invalid>
        <FieldLabel htmlFor="address">Address</FieldLabel>
        <Input id="address" aria-invalid defaultValue="100.64" />
        <FieldError>Enter a full Tailscale IP.</FieldError>
      </Field>
      <Field orientation="horizontal">
        <FieldContent>
          <FieldLabel htmlFor="awake">Keep awake</FieldLabel>
          <FieldDescription>Prevent sleep while an agent is working.</FieldDescription>
        </FieldContent>
        <Switch id="awake" defaultChecked />
      </Field>
    </FieldGroup>
  ),
};

export const Switches: StoryObj = {
  render: () => (
    <div className="flex items-center gap-4">
      <Switch aria-label="Off" />
      <Switch aria-label="On" defaultChecked />
      <Switch aria-label="Small" size="sm" defaultChecked />
      <Switch aria-label="Disabled" disabled />
    </div>
  ),
};

export const Choices: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-5">
      <Label>
        <Checkbox defaultChecked />
        Include uncommitted changes
      </Label>
      <RadioGroup defaultValue="summary" aria-label="Transcript density">
        {["Summary", "Normal", "Verbose"].map((name) => (
          <Label key={name}>
            <RadioGroupItem value={name.toLowerCase()} />
            {name}
          </Label>
        ))}
      </RadioGroup>
    </div>
  ),
};
