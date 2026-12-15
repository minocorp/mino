import { fn } from "storybook/test";

import preview from "../../.storybook/preview";
import { Button } from "./button";
import { Checkbox } from "./checkbox";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSeparator,
  FieldSet,
  FieldTitle,
} from "./field";
import { Input } from "./input";
import { NativeSelect, NativeSelectOption } from "./native-select";
import { RadioGroup, RadioGroupItem } from "./radio-group";
import { Switch } from "./switch";
import { Textarea } from "./textarea";

const meta = preview.meta({
  title: "Inputs/Field",
  component: Field,
  argTypes: {
    orientation: { control: "select", options: ["vertical", "horizontal", "responsive"] },
  },
  decorators: [
    (Story) => (
      <div className="w-96">
        <Story />
      </div>
    ),
  ],
});

export const Default = meta.story({
  render: (args) => (
    <Field {...args}>
      <FieldLabel htmlFor="field-title">Project title</FieldLabel>
      <Input id="field-title" placeholder="Website redesign" />
      <FieldDescription>Keep it short. You can add details in notes.</FieldDescription>
    </Field>
  ),
});

export const Horizontal = meta.story({
  args: { orientation: "horizontal" },
  render: (args) => (
    <Field {...args}>
      <FieldContent>
        <FieldLabel htmlFor="field-push">Push notifications</FieldLabel>
        <FieldDescription>Get notified when something needs your attention.</FieldDescription>
      </FieldContent>
      <Switch id="field-push" defaultChecked />
    </Field>
  ),
});

export const Responsive = meta.story({
  args: { orientation: "responsive" },
  render: (args) => (
    <Field {...args}>
      <FieldContent>
        <FieldLabel htmlFor="field-name">Display name</FieldLabel>
        <FieldDescription>Shown on your public profile.</FieldDescription>
      </FieldContent>
      <Input id="field-name" placeholder="Alex Kim" />
    </Field>
  ),
});

export const WithError = meta.story({
  render: (args) => (
    <Field {...args} data-invalid>
      <FieldLabel htmlFor="field-email">Email address</FieldLabel>
      <Input id="field-email" type="email" aria-invalid defaultValue="alex@" />
      <FieldError>Enter a complete email address.</FieldError>
    </Field>
  ),
});

export const MultipleErrors = meta.story({
  render: (args) => (
    <Field {...args} data-invalid>
      <FieldLabel htmlFor="field-pass">Passphrase</FieldLabel>
      <Input id="field-pass" type="password" aria-invalid defaultValue="abc" />
      <FieldError
        errors={[
          { message: "Use at least 12 characters." },
          { message: "Include a number." },
          { message: "Include a number." },
        ]}
      />
    </Field>
  ),
});

export const Disabled = meta.story({
  render: (args) => (
    <Field {...args} data-disabled="true">
      <FieldLabel htmlFor="field-disabled">Account email</FieldLabel>
      <Input id="field-disabled" disabled defaultValue="alex@example.com" />
      <FieldDescription>Managed by your organization.</FieldDescription>
    </Field>
  ),
});

export const CheckboxField = meta.story({
  render: (args) => (
    <Field {...args} orientation="horizontal">
      <Checkbox id="field-agree" />
      <FieldContent>
        <FieldLabel htmlFor="field-agree">Enable email suggestions</FieldLabel>
        <FieldDescription>Suggestions are sent to your email for review.</FieldDescription>
      </FieldContent>
    </Field>
  ),
});

export const ChoiceCards = meta.story({
  render: () => (
    <FieldGroup>
      <FieldSet>
        <FieldLegend variant="label">Notification style</FieldLegend>
        <RadioGroup defaultValue="gentle" aria-label="Notification style">
          <FieldLabel htmlFor="style-gentle">
            <Field orientation="horizontal">
              <FieldContent>
                <FieldTitle>Gentle</FieldTitle>
                <FieldDescription>One quiet notification at the scheduled time.</FieldDescription>
              </FieldContent>
              <RadioGroupItem value="gentle" id="style-gentle" />
            </Field>
          </FieldLabel>
          <FieldLabel htmlFor="style-persistent">
            <Field orientation="horizontal">
              <FieldContent>
                <FieldTitle>Persistent</FieldTitle>
                <FieldDescription>Repeat every 10 minutes until acknowledged.</FieldDescription>
              </FieldContent>
              <RadioGroupItem value="persistent" id="style-persistent" />
            </Field>
          </FieldLabel>
        </RadioGroup>
      </FieldSet>
    </FieldGroup>
  ),
});

export const FullForm = meta.story({
  render: () => (
    <form className="w-full" onSubmit={fn()}>
      <FieldGroup>
        <FieldSet>
          <FieldLegend>New event</FieldLegend>
          <FieldDescription>Attendees are notified at the time you choose.</FieldDescription>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="form-title">Title</FieldLabel>
              <Input id="form-title" placeholder="Team sync" />
            </Field>
            <Field>
              <FieldLabel htmlFor="form-notes">Notes</FieldLabel>
              <Textarea id="form-notes" placeholder="Add agenda items or context" />
              <FieldDescription>Optional.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="form-repeat">Repeat</FieldLabel>
              <NativeSelect id="form-repeat" className="w-full">
                <NativeSelectOption value="never">Never</NativeSelectOption>
                <NativeSelectOption value="daily">Daily</NativeSelectOption>
                <NativeSelectOption value="weekly">Weekly</NativeSelectOption>
              </NativeSelect>
            </Field>
          </FieldGroup>
        </FieldSet>
        <FieldSeparator>Delivery</FieldSeparator>
        <Field orientation="horizontal">
          <Switch id="form-push" defaultChecked />
          <FieldLabel htmlFor="form-push">Send a push notification</FieldLabel>
        </Field>
        <Field orientation="horizontal">
          <Button type="submit">Save event</Button>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </Field>
      </FieldGroup>
    </form>
  ),
});
