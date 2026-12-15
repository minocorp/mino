import { fn } from "storybook/test";

import preview from "../../.storybook/preview";
import { Field, FieldDescription, FieldError } from "./field";
import { Label } from "./label";
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "./native-select";

const meta = preview.meta({
  title: "Inputs/NativeSelect",
  component: NativeSelect,
  args: { "aria-label": "Priority", onChange: fn() },
  argTypes: {
    size: { control: "select", options: ["default", "sm"] },
    disabled: { control: "boolean" },
  },
  render: (args) => (
    <NativeSelect {...args}>
      <NativeSelectOption value="">Choose priority</NativeSelectOption>
      <NativeSelectOption value="low">Low</NativeSelectOption>
      <NativeSelectOption value="medium">Medium</NativeSelectOption>
      <NativeSelectOption value="high">High</NativeSelectOption>
    </NativeSelect>
  ),
});

export const Default = meta.story();

export const Sizes = meta.story({
  render: (args) => (
    <div className="flex items-center gap-3">
      <NativeSelect {...args} size="sm" aria-label="Small priority">
        <NativeSelectOption>Small</NativeSelectOption>
        <NativeSelectOption>Low</NativeSelectOption>
      </NativeSelect>
      <NativeSelect {...args} size="default" aria-label="Default priority">
        <NativeSelectOption>Default</NativeSelectOption>
        <NativeSelectOption>Low</NativeSelectOption>
      </NativeSelect>
    </div>
  ),
});

export const Groups = meta.story({
  args: { "aria-label": "List" },
  render: (args) => (
    <NativeSelect {...args}>
      <NativeSelectOption value="">Move to list</NativeSelectOption>
      <NativeSelectOptGroup label="Personal">
        <NativeSelectOption value="home">Home</NativeSelectOption>
        <NativeSelectOption value="groceries">Groceries</NativeSelectOption>
      </NativeSelectOptGroup>
      <NativeSelectOptGroup label="Work">
        <NativeSelectOption value="projects">Projects</NativeSelectOption>
        <NativeSelectOption value="meetings">Meetings</NativeSelectOption>
      </NativeSelectOptGroup>
    </NativeSelect>
  ),
});

export const Disabled = meta.story({ args: { disabled: true } });

export const DisabledOption = meta.story({
  render: (args) => (
    <NativeSelect {...args}>
      <NativeSelectOption value="daily">Daily</NativeSelectOption>
      <NativeSelectOption value="weekly">Weekly</NativeSelectOption>
      <NativeSelectOption value="monthly" disabled>
        Monthly (coming soon)
      </NativeSelectOption>
    </NativeSelect>
  ),
});

export const Invalid = meta.story({
  args: { "aria-invalid": true },
});

export const InField = meta.story({
  render: (args) => (
    <Field data-invalid className="w-64">
      <Label htmlFor="ns-repeat">Repeat</Label>
      <NativeSelect {...args} id="ns-repeat" aria-label={undefined} aria-invalid className="w-full">
        <NativeSelectOption value="">Select a schedule</NativeSelectOption>
        <NativeSelectOption value="daily">Daily</NativeSelectOption>
        <NativeSelectOption value="weekly">Weekly</NativeSelectOption>
      </NativeSelect>
      <FieldDescription>How often this report repeats.</FieldDescription>
      <FieldError>Pick a schedule.</FieldError>
    </Field>
  ),
});
