import { ArchiveIcon, CheckIcon, StarIcon, Trash2Icon } from "lucide-react";
import * as React from "react";

import preview from "../../.storybook/preview";
import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "./context-menu";

const meta = preview.meta({
  title: "Overlays/Context Menu",
  component: ContextMenu,
});

const TriggerArea = ({ children }: { children: React.ReactNode }) => (
  <ContextMenuTrigger className="flex h-40 w-72 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
    {children}
  </ContextMenuTrigger>
);

export const Default = meta.story({
  render: (args) => (
    <ContextMenu {...args}>
      <TriggerArea>Right click on this file</TriggerArea>
      <ContextMenuContent className="w-56">
        <ContextMenuGroup>
          <ContextMenuLabel>File</ContextMenuLabel>
          <ContextMenuItem>
            <CheckIcon />
            Mark as done
            <ContextMenuShortcut>Cmd+D</ContextMenuShortcut>
          </ContextMenuItem>
          <ContextMenuItem>
            <StarIcon />
            Add to favorites
            <ContextMenuShortcut>Cmd+R</ContextMenuShortcut>
          </ContextMenuItem>
          <ContextMenuItem>
            <ArchiveIcon />
            Archive
            <ContextMenuShortcut>Cmd+E</ContextMenuShortcut>
          </ContextMenuItem>
        </ContextMenuGroup>
        <ContextMenuSeparator />
        <ContextMenuItem variant="destructive">
          <Trash2Icon />
          Delete
          <ContextMenuShortcut>Del</ContextMenuShortcut>
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  ),
});

const Full = (args: React.ComponentProps<typeof ContextMenu>) => {
  const [pinned, setPinned] = React.useState(true);
  const [priority, setPriority] = React.useState("normal");
  return (
    <ContextMenu {...args}>
      <TriggerArea>Right click on this message</TriggerArea>
      <ContextMenuContent className="w-56">
        <ContextMenuItem>Reply</ContextMenuItem>
        <ContextMenuItem>Forward</ContextMenuItem>
        <ContextMenuSub>
          <ContextMenuSubTrigger>Schedule</ContextMenuSubTrigger>
          <ContextMenuSubContent>
            <ContextMenuItem>In 1 hour</ContextMenuItem>
            <ContextMenuItem>Tomorrow morning</ContextMenuItem>
            <ContextMenuItem>Next week</ContextMenuItem>
          </ContextMenuSubContent>
        </ContextMenuSub>
        <ContextMenuSeparator />
        <ContextMenuCheckboxItem checked={pinned} onCheckedChange={setPinned}>
          Pin to top
        </ContextMenuCheckboxItem>
        <ContextMenuSeparator />
        <ContextMenuGroup>
          <ContextMenuLabel>Priority</ContextMenuLabel>
          <ContextMenuRadioGroup value={priority} onValueChange={setPriority}>
            <ContextMenuRadioItem value="high">High</ContextMenuRadioItem>
            <ContextMenuRadioItem value="normal">Normal</ContextMenuRadioItem>
            <ContextMenuRadioItem value="low">Low</ContextMenuRadioItem>
          </ContextMenuRadioGroup>
        </ContextMenuGroup>
      </ContextMenuContent>
    </ContextMenu>
  );
};

export const WithSubmenuAndOptions = meta.story({
  render: (args) => <Full {...args} />,
});
