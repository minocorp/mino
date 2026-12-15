import { ArchiveIcon, ChevronDownIcon, MinusIcon, PlusIcon, SearchIcon } from "lucide-react";
import { fn } from "storybook/test";

import preview from "../../.storybook/preview";
import { Button } from "./button";
import { ButtonGroup, ButtonGroupSeparator, ButtonGroupText } from "./button-group";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./dropdown-menu";
import { Input } from "./input";

const meta = preview.meta({
  title: "Inputs/ButtonGroup",
  component: ButtonGroup,
  argTypes: {
    orientation: { control: "select", options: ["horizontal", "vertical"] },
  },
  render: (args) => (
    <ButtonGroup {...args}>
      <Button variant="outline" onClick={fn()}>
        Day
      </Button>
      <Button variant="outline" onClick={fn()}>
        Week
      </Button>
      <Button variant="outline" onClick={fn()}>
        Month
      </Button>
    </ButtonGroup>
  ),
});

export const Default = meta.story();

export const Vertical = meta.story({
  args: { orientation: "vertical" },
  render: (args) => (
    <ButtonGroup {...args} aria-label="Zoom">
      <Button variant="outline" size="icon" aria-label="Zoom in" onClick={fn()}>
        <PlusIcon />
      </Button>
      <Button variant="outline" size="icon" aria-label="Zoom out" onClick={fn()}>
        <MinusIcon />
      </Button>
    </ButtonGroup>
  ),
});

export const WithSeparator = meta.story({
  render: (args) => (
    <ButtonGroup {...args}>
      <Button variant="secondary" onClick={fn()}>
        Archive
      </Button>
      <ButtonGroupSeparator />
      <Button variant="secondary" onClick={fn()}>
        Schedule
      </Button>
      <ButtonGroupSeparator />
      <Button variant="secondary" onClick={fn()}>
        Delete
      </Button>
    </ButtonGroup>
  ),
});

export const WithText = meta.story({
  render: (args) => (
    <ButtonGroup {...args}>
      <ButtonGroupText>Due</ButtonGroupText>
      <Button variant="outline" onClick={fn()}>
        Tomorrow
      </Button>
    </ButtonGroup>
  ),
});

export const WithInput = meta.story({
  render: (args) => (
    <ButtonGroup {...args}>
      <Input aria-label="Search files" placeholder="Search files" />
      <Button variant="outline" size="icon" aria-label="Search" onClick={fn()}>
        <SearchIcon />
      </Button>
    </ButtonGroup>
  ),
});

export const Nested = meta.story({
  render: (args) => (
    <ButtonGroup {...args}>
      <ButtonGroup>
        <Button variant="outline" size="icon" aria-label="Add item" onClick={fn()}>
          <PlusIcon />
        </Button>
      </ButtonGroup>
      <ButtonGroup>
        <Button variant="outline" onClick={fn()}>
          Previous
        </Button>
        <Button variant="outline" onClick={fn()}>
          Next
        </Button>
      </ButtonGroup>
    </ButtonGroup>
  ),
});

export const SplitButton = meta.story({
  render: (args) => (
    <ButtonGroup {...args}>
      <Button variant="outline" onClick={fn()}>
        <ArchiveIcon data-icon="inline-start" />
        Archive
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" size="icon" aria-label="More archive options" />}>
          <ChevronDownIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem>Archive and mark read</DropdownMenuItem>
          <DropdownMenuItem>Archive thread</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </ButtonGroup>
  ),
});
