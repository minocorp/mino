import { CheckIcon, PlusIcon } from "lucide-react";

import preview from "../../.storybook/preview";
import {
  Avatar,
  AvatarBadge,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
} from "./avatar";

const meta = preview.meta({
  title: "Display/Avatar",
  component: Avatar,
  argTypes: {
    size: { control: "select", options: ["sm", "default", "lg"] },
  },
});

export const Default = meta.story({
  render: (args) => (
    <Avatar {...args}>
      <AvatarFallback>MN</AvatarFallback>
    </Avatar>
  ),
});

export const Sizes = meta.story({
  render: () => (
    <div className="flex items-center gap-3">
      <Avatar size="sm">
        <AvatarFallback>SK</AvatarFallback>
      </Avatar>
      <Avatar size="default">
        <AvatarFallback>HJ</AvatarFallback>
      </Avatar>
      <Avatar size="lg">
        <AvatarFallback>MN</AvatarFallback>
      </Avatar>
    </div>
  ),
});

export const WithBadge = meta.story({
  render: () => (
    <div className="flex items-center gap-3">
      <Avatar size="sm">
        <AvatarFallback>SK</AvatarFallback>
        <AvatarBadge />
      </Avatar>
      <Avatar>
        <AvatarFallback>HJ</AvatarFallback>
        <AvatarBadge>
          <CheckIcon />
        </AvatarBadge>
      </Avatar>
      <Avatar size="lg">
        <AvatarFallback>MN</AvatarFallback>
        <AvatarBadge>
          <PlusIcon />
        </AvatarBadge>
      </Avatar>
    </div>
  ),
});

export const Group = meta.story({
  render: () => (
    <div className="flex flex-col gap-4">
      <AvatarGroup>
        <Avatar>
          <AvatarFallback>MN</AvatarFallback>
        </Avatar>
        <Avatar>
          <AvatarFallback>HJ</AvatarFallback>
        </Avatar>
        <Avatar>
          <AvatarFallback>SK</AvatarFallback>
        </Avatar>
        <AvatarGroupCount>+4</AvatarGroupCount>
      </AvatarGroup>
      <AvatarGroup>
        <Avatar size="lg">
          <AvatarFallback>MN</AvatarFallback>
        </Avatar>
        <Avatar size="lg">
          <AvatarFallback>HJ</AvatarFallback>
        </Avatar>
        <AvatarGroupCount>+2</AvatarGroupCount>
      </AvatarGroup>
    </div>
  ),
});
