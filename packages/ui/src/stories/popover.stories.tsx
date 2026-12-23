import type { Meta, StoryObj } from "@storybook/react-vite";
import { Search } from "lucide-react";

import { Button } from "@mino/ui/components/button";
import { Kbd } from "@mino/ui/components/kbd";
import { Popover, PopoverContent, PopoverDescription, PopoverHeader, PopoverTitle, PopoverTrigger } from "@mino/ui/components/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@mino/ui/components/tooltip";

const meta: Meta = { title: "Components/Popover" };
export default meta;

export const Default: StoryObj = {
  render: () => (
    <Popover>
      <PopoverTrigger render={<Button variant="outline" />}>Checkout</PopoverTrigger>
      <PopoverContent>
        <PopoverHeader>
          <PopoverTitle>New worktree</PopoverTitle>
          <PopoverDescription>The agent works in its own copy of the project.</PopoverDescription>
        </PopoverHeader>
      </PopoverContent>
    </Popover>
  ),
};

export const WithTooltip: StoryObj = {
  render: () => (
    <Tooltip>
      <TooltipTrigger render={<Button variant="ghost" size="icon" aria-label="Search" />}>
        <Search />
      </TooltipTrigger>
      <TooltipContent>
        Search <Kbd>⌘K</Kbd>
      </TooltipContent>
    </Tooltip>
  ),
};
