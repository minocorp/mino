import { fn } from "storybook/test";

import preview from "../../.storybook/preview";
import { Field, FieldDescription, FieldError } from "./field";
import { Input } from "./input";
import { Label } from "./label";

const meta = preview.meta({
  title: "Inputs/Input",
  component: Input,
  args: {
    "aria-label": "Project title",
    placeholder: "Add a title",
    onChange: fn(),
  },
  argTypes: {
    type: {
      control: "select",
      options: ["text", "email", "password", "search", "number", "date", "file"],
    },
    disabled: { control: "boolean" },
  },
  decorators: [
    (Story) => (
      <div className="w-80">
        <Story />
      </div>
    ),
  ],
});

export const Default = meta.story();

export const Types = meta.story({
  render: (args) => (
    <div className="flex flex-col gap-3">
      <Input {...args} type="text" aria-label="Event title" placeholder="Event name..." />
      <Input {...args} type="email" aria-label="Email address" placeholder="name@example.com" />
      <Input {...args} type="password" aria-label="Vault passphrase" placeholder="Passphrase" />
      <Input {...args} type="search" aria-label="Search documents" placeholder="Search documents" />
      <Input {...args} type="number" aria-label="Delay minutes" placeholder="15" />
      <Input {...args} type="date" aria-label="Due date" />
      <Input {...args} type="file" aria-label="Attach file" />
    </div>
  ),
});

export const WithValue = meta.story({
  args: { defaultValue: "Book team offsite" },
});

export const Disabled = meta.story({
  args: { disabled: true, defaultValue: "Synced from calendar" },
});

export const Invalid = meta.story({
  args: { "aria-invalid": true, defaultValue: "not-an-email", type: "email", "aria-label": "Email address" },
});

export const WithLabel = meta.story({
  render: (args) => (
    <div className="flex flex-col gap-2">
      <Label htmlFor="project-title">Project title</Label>
      <Input {...args} id="project-title" aria-label={undefined} placeholder="Website redesign" />
    </div>
  ),
});

export const InField = meta.story({
  render: (args) => (
    <Field data-invalid>
      <Label htmlFor="forward-email">Email address</Label>
      <Input
        {...args}
        id="forward-email"
        aria-label={undefined}
        type="email"
        aria-invalid
        defaultValue="alex@"
      />
      <FieldDescription>Notifications are sent to this address.</FieldDescription>
      <FieldError>Enter a complete email address.</FieldError>
    </Field>
  ),
});
