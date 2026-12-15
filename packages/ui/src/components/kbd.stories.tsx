import { ArrowUpIcon, CommandIcon } from "lucide-react";

import preview from "../../.storybook/preview";
import { Kbd, KbdGroup } from "./kbd";

const meta = preview.meta({
  title: "Display/Kbd",
  component: Kbd,
  args: { children: "K" },
});

export const Default = meta.story();

export const Group = meta.story({
  render: () => (
    <KbdGroup>
      <Kbd>Ctrl</Kbd>
      <Kbd>Shift</Kbd>
      <Kbd>P</Kbd>
    </KbdGroup>
  ),
});

export const WithIcons = meta.story({
  render: () => (
    <KbdGroup>
      <Kbd>
        <CommandIcon />
      </Kbd>
      <Kbd>
        <ArrowUpIcon />
      </Kbd>
      <Kbd>N</Kbd>
    </KbdGroup>
  ),
});

export const InContext = meta.story({
  render: () => (
    <p className="flex items-center gap-2 text-sm text-muted-foreground">
      Press
      <KbdGroup>
        <Kbd>Ctrl</Kbd>
        <Kbd>B</Kbd>
      </KbdGroup>
      to toggle the sidebar, or
      <Kbd>N</Kbd>
      to create a new file.
    </p>
  ),
});
