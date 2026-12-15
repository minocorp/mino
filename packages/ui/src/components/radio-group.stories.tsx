import { fn } from "storybook/test";

import preview from "../../.storybook/preview";
import { Field, FieldContent, FieldDescription, FieldLabel, FieldLegend, FieldSet } from "./field";
import { Label } from "./label";
import { RadioGroup, RadioGroupItem } from "./radio-group";

const meta = preview.meta({
  title: "Inputs/RadioGroup",
  component: RadioGroup,
  args: {
    defaultValue: "tomorrow",
    "aria-label": "Snooze until",
    onValueChange: fn(),
  },
  argTypes: {
    disabled: { control: "boolean" },
  },
  render: (args) => (
    <RadioGroup {...args}>
      <div className="flex items-center gap-2">
        <RadioGroupItem value="later" id="snooze-later" />
        <Label htmlFor="snooze-later">Later today</Label>
      </div>
      <div className="flex items-center gap-2">
        <RadioGroupItem value="tomorrow" id="snooze-tomorrow" />
        <Label htmlFor="snooze-tomorrow">Tomorrow morning</Label>
      </div>
      <div className="flex items-center gap-2">
        <RadioGroupItem value="week" id="snooze-week" />
        <Label htmlFor="snooze-week">Next week</Label>
      </div>
    </RadioGroup>
  ),
});

export const Default = meta.story();

export const Disabled = meta.story({ args: { disabled: true } });

export const DisabledItem = meta.story({
  render: (args) => (
    <RadioGroup {...args}>
      <div className="flex items-center gap-2">
        <RadioGroupItem value="later" id="di-later" />
        <Label htmlFor="di-later">Later today</Label>
      </div>
      <div className="flex items-center gap-2">
        <RadioGroupItem value="tomorrow" id="di-tomorrow" />
        <Label htmlFor="di-tomorrow">Tomorrow morning</Label>
      </div>
      <div className="flex items-center gap-2">
        <RadioGroupItem value="week" id="di-week" disabled />
        <Label htmlFor="di-week">Next week</Label>
      </div>
    </RadioGroup>
  ),
});

export const Invalid = meta.story({
  render: (args) => (
    <RadioGroup {...args} defaultValue={undefined}>
      <div className="flex items-center gap-2">
        <RadioGroupItem value="daily" id="inv-daily" aria-invalid />
        <Label htmlFor="inv-daily">Daily</Label>
      </div>
      <div className="flex items-center gap-2">
        <RadioGroupItem value="weekly" id="inv-weekly" aria-invalid />
        <Label htmlFor="inv-weekly">Weekly</Label>
      </div>
    </RadioGroup>
  ),
});

export const WithDescriptions = meta.story({
  args: { defaultValue: "brief", "aria-label": undefined, "aria-labelledby": "digest-legend" },
  render: (args) => (
    <FieldSet className="w-96">
      <FieldLegend id="digest-legend" variant="label">
        Daily digest
      </FieldLegend>
      <RadioGroup {...args}>
        <Field orientation="horizontal">
          <RadioGroupItem value="brief" id="digest-brief" />
          <FieldContent>
            <FieldLabel htmlFor="digest-brief">Brief</FieldLabel>
            <FieldDescription>Top three updates.</FieldDescription>
          </FieldContent>
        </Field>
        <Field orientation="horizontal">
          <RadioGroupItem value="full" id="digest-full" />
          <FieldContent>
            <FieldLabel htmlFor="digest-full">Full</FieldLabel>
            <FieldDescription>Every update and unread notification.</FieldDescription>
          </FieldContent>
        </Field>
        <Field orientation="horizontal">
          <RadioGroupItem value="off" id="digest-off" />
          <FieldContent>
            <FieldLabel htmlFor="digest-off">Off</FieldLabel>
            <FieldDescription>No digest. Check back when you need it.</FieldDescription>
          </FieldContent>
        </Field>
      </RadioGroup>
    </FieldSet>
  ),
});
