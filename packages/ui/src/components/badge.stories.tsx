import { ArrowRightIcon, CheckIcon } from "lucide-react";

import preview from "../../.storybook/preview";
import { Badge } from "./badge";

const meta = preview.meta({
  title: "Display/Badge",
  component: Badge,
  args: { children: "Badge" },
  argTypes: {
    variant: {
      control: "select",
      options: [
        "default",
        "secondary",
        "destructive",
        "success",
        "warning",
        "info",
        "outline",
        "ghost",
        "link",
      ],
    },
  },
});

export const Default = meta.story();

export const Variants = meta.story({
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <Badge variant="default">Default</Badge>
      <Badge variant="secondary">Secondary</Badge>
      <Badge variant="destructive">Destructive</Badge>
      <Badge variant="success">Success</Badge>
      <Badge variant="warning">Warning</Badge>
      <Badge variant="info">Info</Badge>
      <Badge variant="outline">Outline</Badge>
      <Badge variant="ghost">Ghost</Badge>
      <Badge variant="link">Link</Badge>
    </div>
  ),
});

export const WithIcon = meta.story({
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <Badge variant="success">
        <CheckIcon data-icon="inline-start" />
        Done
      </Badge>
      <Badge variant="info">
        Open
        <ArrowRightIcon data-icon="inline-end" />
      </Badge>
    </div>
  ),
});

export const AsLink = meta.story({
  render: () => (
    <Badge render={<a href="#updates" />} variant="secondary">
      12 new updates
    </Badge>
  ),
});

export const Statuses = meta.story({
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <Badge variant="secondary">Draft</Badge>
      <Badge variant="info">In progress</Badge>
      <Badge variant="warning">Due soon</Badge>
      <Badge variant="destructive">Overdue</Badge>
      <Badge variant="success">Done</Badge>
    </div>
  ),
});
