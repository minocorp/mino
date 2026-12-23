import type { Meta, StoryObj } from "@storybook/react-vite";

import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut } from "@mino/ui/components/command";

const meta: Meta = { title: "Components/Command" };
export default meta;

export const Palette: StoryObj = {
  render: () => (
    <Command className="w-110 ring-1 ring-foreground/10">
      <CommandInput placeholder="Search sessions and commands…" />
      <CommandList>
        <CommandEmpty>No results</CommandEmpty>
        <CommandGroup heading="Sessions">
          <CommandItem>Fix daemon restart</CommandItem>
          <CommandItem>Move the ui into a package</CommandItem>
        </CommandGroup>
        <CommandGroup heading="Commands">
          <CommandItem>
            New session
            <CommandShortcut>⌘N</CommandShortcut>
          </CommandItem>
          <CommandItem>
            Settings
            <CommandShortcut>⌘,</CommandShortcut>
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </Command>
  ),
};
