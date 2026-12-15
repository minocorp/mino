import {
  BellIcon,
  FileIcon,
  FolderIcon,
  PlusIcon,
  SettingsIcon,
} from "lucide-react";
import * as React from "react";
import { fn } from "storybook/test";

import preview from "../../.storybook/preview";
import { Button } from "./button";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "./command";
import { Kbd } from "./kbd";

const meta = preview.meta({
  title: "Overlays/Command",
  component: Command,
  args: { onValueChange: fn() },
});

const Items = () => (
  <>
    <CommandEmpty>No results found.</CommandEmpty>
    <CommandGroup heading="Create">
      <CommandItem>
        <PlusIcon />
        New file
        <CommandShortcut>Cmd+N</CommandShortcut>
      </CommandItem>
      <CommandItem>
        <FolderIcon />
        New folder
        <CommandShortcut>Cmd+Shift+N</CommandShortcut>
      </CommandItem>
    </CommandGroup>
    <CommandSeparator />
    <CommandGroup heading="Go to">
      <CommandItem>
        <FileIcon />
        Documents
        <CommandShortcut>G D</CommandShortcut>
      </CommandItem>
      <CommandItem>
        <FolderIcon />
        Projects
        <CommandShortcut>G P</CommandShortcut>
      </CommandItem>
      <CommandItem>
        <BellIcon />
        Notifications
        <CommandShortcut>G N</CommandShortcut>
      </CommandItem>
    </CommandGroup>
    <CommandSeparator />
    <CommandGroup heading="Settings">
      <CommandItem>
        <SettingsIcon />
        Preferences
        <CommandShortcut>Cmd+,</CommandShortcut>
      </CommandItem>
    </CommandGroup>
  </>
);

export const Default = meta.story({
  render: (args) => (
    <Command {...args} className="w-96 rounded-lg border shadow-md">
      <CommandInput placeholder="Type a command or search..." />
      <CommandList>
        <Items />
      </CommandList>
    </Command>
  ),
});

export const EmptyState = meta.story({
  render: (args) => (
    <Command {...args} className="w-96 rounded-lg border shadow-md">
      <CommandInput placeholder="Type a command or search..." defaultValue="zzzz" />
      <CommandList>
        <Items />
      </CommandList>
    </Command>
  ),
});

const PaletteDialog = ({ defaultOpen }: { defaultOpen: boolean }) => {
  const [open, setOpen] = React.useState(defaultOpen);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Open command palette <Kbd>Cmd+K</Kbd>
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen}>
        <Command>
          <CommandInput placeholder="Type a command or search..." />
          <CommandList>
            <Items />
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
};

export const InDialog = meta.story({
  render: () => <PaletteDialog defaultOpen={false} />,
});

export const InDialogOpen = meta.story({
  render: () => <PaletteDialog defaultOpen />,
});
