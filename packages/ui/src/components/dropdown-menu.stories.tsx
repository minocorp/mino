import {
  ArchiveIcon,
  CheckIcon,
  FileIcon,
  PlusIcon,
  StarIcon,
  Trash2Icon,
} from "lucide-react";
import * as React from "react";
import { fn } from "storybook/test";

import preview from "../../.storybook/preview";
import { Button } from "./button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "./dropdown-menu";

const meta = preview.meta({
  title: "Overlays/Dropdown Menu",
  component: DropdownMenu,
  args: { onOpenChange: fn() },
});

export const Default = meta.story({
  render: (args) => (
    <DropdownMenu {...args}>
      <DropdownMenuTrigger render={<Button variant="outline" />}>Actions</DropdownMenuTrigger>
      <DropdownMenuContent className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>File</DropdownMenuLabel>
          <DropdownMenuItem>
            <CheckIcon />
            Mark as done
            <DropdownMenuShortcut>Cmd+D</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem>
            <StarIcon />
            Add to favorites
            <DropdownMenuShortcut>Cmd+R</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem>
            <ArchiveIcon />
            Archive
            <DropdownMenuShortcut>Cmd+E</DropdownMenuShortcut>
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive">
          <Trash2Icon />
          Delete
          <DropdownMenuShortcut>Del</DropdownMenuShortcut>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  ),
});

export const DefaultOpen = meta.story({
  args: { defaultOpen: true },
  render: Default.input.render,
});

export const WithSubmenu = meta.story({
  args: { defaultOpen: true },
  render: (args) => (
    <DropdownMenu {...args}>
      <DropdownMenuTrigger render={<Button variant="outline" />}>New</DropdownMenuTrigger>
      <DropdownMenuContent className="w-56">
        <DropdownMenuItem>
          <PlusIcon />
          File
        </DropdownMenuItem>
        <DropdownMenuItem>
          <FileIcon />
          Template
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <StarIcon />
            Shortcut
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuItem>In 1 hour</DropdownMenuItem>
            <DropdownMenuItem>Tomorrow morning</DropdownMenuItem>
            <DropdownMenuItem>Next week</DropdownMenuItem>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      </DropdownMenuContent>
    </DropdownMenu>
  ),
});

const CheckboxItems = (args: React.ComponentProps<typeof DropdownMenu>) => {
  const [showCompleted, setShowCompleted] = React.useState(true);
  const [showShared, setShowShared] = React.useState(false);
  const [showArchived, setShowArchived] = React.useState(false);
  return (
    <DropdownMenu {...args}>
      <DropdownMenuTrigger render={<Button variant="outline" />}>View</DropdownMenuTrigger>
      <DropdownMenuContent className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Show in file list</DropdownMenuLabel>
          <DropdownMenuCheckboxItem checked={showCompleted} onCheckedChange={setShowCompleted}>
            Completed
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem checked={showShared} onCheckedChange={setShowShared}>
            Shared
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem checked={showArchived} onCheckedChange={setShowArchived}>
            Archived
          </DropdownMenuCheckboxItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export const Checkboxes = meta.story({
  args: { defaultOpen: true },
  render: (args) => <CheckboxItems {...args} />,
});

const RadioItems = (args: React.ComponentProps<typeof DropdownMenu>) => {
  const [sort, setSort] = React.useState("due");
  return (
    <DropdownMenu {...args}>
      <DropdownMenuTrigger render={<Button variant="outline" />}>Sort</DropdownMenuTrigger>
      <DropdownMenuContent className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Sort files by</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={sort} onValueChange={setSort}>
            <DropdownMenuRadioItem value="due">Due date</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="created">Date created</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="priority">Priority</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export const RadioGroup = meta.story({
  args: { defaultOpen: true },
  render: (args) => <RadioItems {...args} />,
});
