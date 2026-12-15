import { CopyIcon, MailIcon, PlusIcon, SearchIcon, SendIcon } from "lucide-react";
import { fn } from "storybook/test";

import preview from "../../.storybook/preview";
import { Field, FieldError } from "./field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea,
} from "./input-group";
import { Kbd } from "./kbd";
import { Label } from "./label";

const meta = preview.meta({
  title: "Inputs/InputGroup",
  component: InputGroup,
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
    <InputGroup {...args}>
      <InputGroupInput aria-label="Search files" placeholder="Search files" />
    </InputGroup>
  ),
});

export const IconStart = meta.story({
  render: (args) => (
    <InputGroup {...args}>
      <InputGroupAddon>
        <SearchIcon />
      </InputGroupAddon>
      <InputGroupInput aria-label="Search documents" placeholder="Search documents" />
    </InputGroup>
  ),
});

export const IconEnd = meta.story({
  render: (args) => (
    <InputGroup {...args}>
      <InputGroupInput aria-label="Email address" type="email" placeholder="name@example.com" />
      <InputGroupAddon align="inline-end">
        <MailIcon />
      </InputGroupAddon>
    </InputGroup>
  ),
});

export const TextAddons = meta.story({
  render: (args) => (
    <div className="flex flex-col gap-3">
      <InputGroup {...args}>
        <InputGroupAddon>
          <InputGroupText>https://</InputGroupText>
        </InputGroupAddon>
        <InputGroupInput aria-label="Calendar feed URL" placeholder="calendar.example.com" />
        <InputGroupAddon align="inline-end">
          <InputGroupText>.ics</InputGroupText>
        </InputGroupAddon>
      </InputGroup>
      <InputGroup {...args}>
        <InputGroupAddon>
          <InputGroupText>Delay</InputGroupText>
        </InputGroupAddon>
        <InputGroupInput aria-label="Delay minutes" type="number" defaultValue={15} />
        <InputGroupAddon align="inline-end">
          <InputGroupText>min</InputGroupText>
        </InputGroupAddon>
      </InputGroup>
    </div>
  ),
});

export const WithButton = meta.story({
  render: (args) => (
    <InputGroup {...args}>
      <InputGroupInput aria-label="Share link" readOnly defaultValue="https://example.com/s/4f9a21" />
      <InputGroupAddon align="inline-end">
        <InputGroupButton aria-label="Copy link" size="icon-xs" onClick={fn()}>
          <CopyIcon />
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  ),
});

export const WithKbd = meta.story({
  render: (args) => (
    <InputGroup {...args}>
      <InputGroupAddon>
        <SearchIcon />
      </InputGroupAddon>
      <InputGroupInput aria-label="Quick find" placeholder="Quick find" />
      <InputGroupAddon align="inline-end">
        <Kbd>⌘K</Kbd>
      </InputGroupAddon>
    </InputGroup>
  ),
});

export const TextButtonEnd = meta.story({
  render: (args) => (
    <InputGroup {...args}>
      <InputGroupInput aria-label="New item" placeholder="Add an item" />
      <InputGroupAddon align="inline-end">
        <InputGroupButton variant="secondary" onClick={fn()}>
          <PlusIcon />
          Add
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  ),
});

export const ButtonSizes = meta.story({
  render: (args) => (
    <div className="flex flex-col gap-3">
      <InputGroup {...args}>
        <InputGroupInput aria-label="Extra small" placeholder="xs" />
        <InputGroupAddon align="inline-end">
          <InputGroupButton size="xs" variant="outline">
            Save
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      <InputGroup {...args}>
        <InputGroupInput aria-label="Small" placeholder="sm" />
        <InputGroupAddon align="inline-end">
          <InputGroupButton size="sm" variant="outline">
            Save
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      <InputGroup {...args}>
        <InputGroupInput aria-label="Icon small" placeholder="icon-sm" />
        <InputGroupAddon align="inline-end">
          <InputGroupButton size="icon-sm" aria-label="Send">
            <SendIcon />
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </div>
  ),
});

export const Textarea = meta.story({
  render: (args) => (
    <InputGroup {...args}>
      <InputGroupTextarea aria-label="Message" placeholder="Write a message" rows={3} />
      <InputGroupAddon align="block-end">
        <InputGroupText>0 / 500</InputGroupText>
        <InputGroupButton variant="default" size="icon-xs" className="ml-auto" aria-label="Send message">
          <SendIcon />
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  ),
});

export const BlockStart = meta.story({
  render: (args) => (
    <InputGroup {...args}>
      <InputGroupAddon align="block-start">
        <InputGroupText>Note title</InputGroupText>
      </InputGroupAddon>
      <InputGroupInput aria-label="Note title" placeholder="Weekly review" />
    </InputGroup>
  ),
});

export const Disabled = meta.story({
  render: (args) => (
    <InputGroup {...args} data-disabled="true">
      <InputGroupAddon>
        <SearchIcon />
      </InputGroupAddon>
      <InputGroupInput aria-label="Search disabled" placeholder="Search is unavailable offline" disabled />
    </InputGroup>
  ),
});

export const Invalid = meta.story({
  render: (args) => (
    <Field data-invalid>
      <Label htmlFor="ig-email">Email address</Label>
      <InputGroup {...args}>
        <InputGroupInput id="ig-email" type="email" aria-invalid defaultValue="alex@" />
        <InputGroupAddon align="inline-end">
          <MailIcon />
        </InputGroupAddon>
      </InputGroup>
      <FieldError>Enter a complete email address.</FieldError>
    </Field>
  ),
});
