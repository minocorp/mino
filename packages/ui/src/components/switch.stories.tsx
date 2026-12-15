import { fn } from "storybook/test";

import preview from "../../.storybook/preview";
import { Field, FieldContent, FieldDescription, FieldLabel } from "./field";
import { Label } from "./label";
import { Switch } from "./switch";

const meta = preview.meta({
  title: "Inputs/Switch",
  component: Switch,
  args: { "aria-label": "Enable notifications", onCheckedChange: fn() },
  argTypes: {
    size: { control: "select", options: ["default", "sm"] },
    checked: { control: "boolean" },
    defaultChecked: { control: "boolean" },
    disabled: { control: "boolean" },
  },
});

export const Default = meta.story();

export const Checked = meta.story({ args: { defaultChecked: true } });

export const Sizes = meta.story({
  render: (args) => (
    <div className="flex items-center gap-4">
      <Switch {...args} size="sm" aria-label="Small switch" defaultChecked />
      <Switch {...args} size="default" aria-label="Default switch" defaultChecked />
    </div>
  ),
});

export const Disabled = meta.story({
  render: (args) => (
    <div className="flex items-center gap-4">
      <Switch {...args} disabled aria-label="Disabled off" />
      <Switch {...args} disabled defaultChecked aria-label="Disabled on" />
    </div>
  ),
});

export const Invalid = meta.story({ args: { "aria-invalid": true } });

export const WithLabel = meta.story({
  render: (args) => (
    <div className="flex items-center gap-2">
      <Switch {...args} id="quiet-hours" aria-label={undefined} />
      <Label htmlFor="quiet-hours">Quiet hours</Label>
    </div>
  ),
});

export const WithDescription = meta.story({
  render: (args) => (
    <Field orientation="horizontal" className="max-w-sm">
      <FieldContent>
        <FieldLabel htmlFor="auto-sort">Sort items automatically</FieldLabel>
        <FieldDescription>New items are grouped into folders by type.</FieldDescription>
      </FieldContent>
      <Switch {...args} id="auto-sort" aria-label={undefined} defaultChecked />
    </Field>
  ),
});
