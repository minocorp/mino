import preview from "../../.storybook/preview";
import { Checkbox } from "./checkbox";
import { Input } from "./input";
import { Label } from "./label";

const meta = preview.meta({
  title: "Inputs/Label",
  component: Label,
  args: { children: "Project name" },
});

export const Default = meta.story();

export const WithInput = meta.story({
  render: (args) => (
    <div className="flex w-80 flex-col gap-2">
      <Label {...args} htmlFor="label-title">
        Project name
      </Label>
      <Input id="label-title" placeholder="Water the plants" />
    </div>
  ),
});

export const WithCheckbox = meta.story({
  render: (args) => (
    <div className="flex items-center gap-2">
      <Checkbox id="label-remind" />
      <Label {...args} htmlFor="label-remind">
        Remind me tomorrow morning
      </Label>
    </div>
  ),
});

export const DisabledPeer = meta.story({
  render: (args) => (
    <div className="flex items-center gap-2">
      <Checkbox id="label-disabled" disabled className="peer" />
      <Label {...args} htmlFor="label-disabled">
        Sync with calendar
      </Label>
    </div>
  ),
});
