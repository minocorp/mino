import type { Meta, StoryObj } from "@storybook/react-vite";
import { Folder, Search } from "lucide-react";

import { Input } from "@mino/ui/components/input";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@mino/ui/components/input-group";
import { Textarea } from "@mino/ui/components/textarea";

const meta: Meta = {
  title: "Components/Input",
  decorators: [
    (Story) => (
      <div className="flex w-80 flex-col gap-3">
        <Story />
      </div>
    ),
  ],
};
export default meta;

export const States: StoryObj = {
  render: () => (
    <>
      <Input aria-label="Address" placeholder="Tailscale IP, such as 100.64.0.12" />
      <Input aria-label="Invalid address" aria-invalid defaultValue="100.64" />
      <Input aria-label="Disabled address" disabled defaultValue="100.64.0.12" />
    </>
  ),
};

export const Group: StoryObj = {
  render: () => (
    <>
      <InputGroup>
        <InputGroupInput aria-label="Search" placeholder="Search sessions…" />
        <InputGroupAddon>
          <Search />
        </InputGroupAddon>
      </InputGroup>
      <InputGroup>
        <InputGroupInput aria-label="Folder" defaultValue="~/Projects" />
        <InputGroupAddon>
          <Folder />
        </InputGroupAddon>
        <InputGroupAddon align="inline-end">
          <InputGroupButton>Choose</InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </>
  ),
};

export const Multiline: StoryObj = {
  render: () => <Textarea aria-label="Review comment" placeholder="Comment on line 12…" />,
};
