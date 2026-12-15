import { fn } from "storybook/test";

import preview from "../../.storybook/preview";
import { Field, FieldDescription, FieldError } from "./field";
import { Label } from "./label";
import { Textarea } from "./textarea";

const meta = preview.meta({
  title: "Inputs/Textarea",
  component: Textarea,
  args: {
    "aria-label": "Note",
    placeholder: "Write a note",
    onChange: fn(),
  },
  argTypes: {
    disabled: { control: "boolean" },
    rows: { control: "number" },
  },
  decorators: [
    (Story) => (
      <div className="w-96">
        <Story />
      </div>
    ),
  ],
});

export const Default = meta.story();

export const WithValue = meta.story({
  args: {
    defaultValue:
      "Call the landlord about the lease renewal.\nAsk about the parking spot and the new rent.",
  },
});

export const Rows = meta.story({
  args: { rows: 6 },
});

export const Disabled = meta.story({
  args: { disabled: true, defaultValue: "This note is locked while it syncs." },
});

export const Invalid = meta.story({
  args: { "aria-invalid": true, defaultValue: "" },
});

export const WithLabel = meta.story({
  render: (args) => (
    <Field>
      <Label htmlFor="note">Note</Label>
      <Textarea {...args} id="note" aria-label={undefined} />
      <FieldDescription>Notes are visible to everyone on the project.</FieldDescription>
    </Field>
  ),
});

export const WithError = meta.story({
  render: (args) => (
    <Field data-invalid>
      <Label htmlFor="note-error">Note</Label>
      <Textarea {...args} id="note-error" aria-label={undefined} aria-invalid />
      <FieldError>A note cannot be empty.</FieldError>
    </Field>
  ),
});
