import { fn } from "storybook/test";

import preview from "../../.storybook/preview";
import { Checkbox } from "./checkbox";
import { Field, FieldContent, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "./field";
import { Label } from "./label";

const meta = preview.meta({
  title: "Inputs/Checkbox",
  component: Checkbox,
  args: { "aria-label": "Select item", onCheckedChange: fn() },
  argTypes: {
    checked: { control: "boolean" },
    defaultChecked: { control: "boolean" },
    disabled: { control: "boolean" },
    indeterminate: { control: "boolean" },
  },
});

export const Default = meta.story();

export const Checked = meta.story({ args: { defaultChecked: true } });

export const Indeterminate = meta.story({ args: { indeterminate: true } });

export const Disabled = meta.story({
  render: (args) => (
    <div className="flex items-center gap-4">
      <Checkbox {...args} disabled aria-label="Disabled unchecked" />
      <Checkbox {...args} disabled defaultChecked aria-label="Disabled checked" />
    </div>
  ),
});

export const Invalid = meta.story({ args: { "aria-invalid": true } });

export const WithLabel = meta.story({
  render: (args) => (
    <div className="flex items-center gap-2">
      <Checkbox {...args} id="terms" aria-label={undefined} />
      <Label htmlFor="terms">Share my weekly summary by email</Label>
    </div>
  ),
});

export const WithDescription = meta.story({
  render: (args) => (
    <Field orientation="horizontal" className="max-w-sm">
      <Checkbox {...args} id="repeat" aria-label={undefined} defaultChecked />
      <FieldContent>
        <FieldLabel htmlFor="repeat">Repeat weekly</FieldLabel>
        <FieldDescription>The report is sent every Monday at 9:00.</FieldDescription>
      </FieldContent>
    </Field>
  ),
});

export const Group = meta.story({
  render: (args) => (
    <FieldSet className="w-80">
      <FieldLegend variant="label">Notify me about</FieldLegend>
      <FieldGroup className="gap-3">
        <Field orientation="horizontal">
          <Checkbox {...args} id="notify-updates" aria-label={undefined} defaultChecked />
          <FieldLabel htmlFor="notify-updates">Product updates</FieldLabel>
        </Field>
        <Field orientation="horizontal">
          <Checkbox {...args} id="notify-comments" aria-label={undefined} />
          <FieldLabel htmlFor="notify-comments">New comments</FieldLabel>
        </Field>
        <Field orientation="horizontal">
          <Checkbox {...args} id="notify-mentions" aria-label={undefined} />
          <FieldLabel htmlFor="notify-mentions">Mentions</FieldLabel>
        </Field>
      </FieldGroup>
    </FieldSet>
  ),
});

export const WithError = meta.story({
  render: (args) => (
    <Field data-invalid className="max-w-sm">
      <div className="flex items-center gap-2">
        <Checkbox {...args} id="consent" aria-label={undefined} aria-invalid />
        <FieldLabel htmlFor="consent">Allow access to my calendar</FieldLabel>
      </div>
      <FieldError>You must allow calendar access to continue.</FieldError>
    </Field>
  ),
});
