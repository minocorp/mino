import { BellIcon, CalendarIcon, FolderIcon, HomeIcon } from "lucide-react";
import { fn } from "storybook/test";

import preview from "../../.storybook/preview";
import { Field, FieldDescription, FieldError } from "./field";
import { Label } from "./label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "./select";

const priorities = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

const meta = preview.meta({
  title: "Inputs/Select",
  component: Select,
  args: { onValueChange: fn() },
});

export const Default = meta.story({
  render: (args) => (
    <Select {...args} items={priorities}>
      <SelectTrigger aria-label="Priority" className="w-44">
        <SelectValue placeholder="Priority" />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {priorities.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  ),
});

export const WithDefaultValue = meta.story({
  render: (args) => (
    <Select {...args} items={priorities} defaultValue="medium">
      <SelectTrigger aria-label="Priority" className="w-44">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {priorities.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  ),
});

export const Sizes = meta.story({
  render: (args) => (
    <div className="flex items-center gap-3">
      <Select {...args} items={priorities}>
        <SelectTrigger size="sm" aria-label="Small priority" className="w-40">
          <SelectValue placeholder="Small" />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {priorities.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
      <Select {...args} items={priorities}>
        <SelectTrigger size="default" aria-label="Default priority" className="w-40">
          <SelectValue placeholder="Default" />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {priorities.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  ),
});

export const Groups = meta.story({
  render: (args) => (
    <Select {...args}>
      <SelectTrigger aria-label="Move to" className="w-56">
        <SelectValue placeholder="Move to" />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectLabel>Workspace</SelectLabel>
          <SelectItem value="home">Home</SelectItem>
          <SelectItem value="projects">Projects</SelectItem>
        </SelectGroup>
        <SelectSeparator />
        <SelectGroup>
          <SelectLabel>Planning</SelectLabel>
          <SelectItem value="events">Events</SelectItem>
          <SelectItem value="notifications">Notifications</SelectItem>
        </SelectGroup>
      </SelectContent>
    </Select>
  ),
});

export const WithIcons = meta.story({
  render: (args) => (
    <Select {...args} defaultValue="projects">
      <SelectTrigger aria-label="Area" className="w-48">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectItem value="home">
            <HomeIcon />
            Home
          </SelectItem>
          <SelectItem value="projects">
            <FolderIcon />
            Projects
          </SelectItem>
          <SelectItem value="calendar">
            <CalendarIcon />
            Calendar
          </SelectItem>
          <SelectItem value="notifications">
            <BellIcon />
            Notifications
          </SelectItem>
        </SelectGroup>
      </SelectContent>
    </Select>
  ),
});

export const Disabled = meta.story({
  render: (args) => (
    <Select {...args} disabled items={priorities}>
      <SelectTrigger aria-label="Priority" className="w-44">
        <SelectValue placeholder="Priority" />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {priorities.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  ),
});

export const DisabledItem = meta.story({
  render: (args) => (
    <Select {...args}>
      <SelectTrigger aria-label="Repeat" className="w-48">
        <SelectValue placeholder="Repeat" />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectItem value="daily">Daily</SelectItem>
          <SelectItem value="weekly">Weekly</SelectItem>
          <SelectItem value="monthly" disabled>
            Monthly
          </SelectItem>
        </SelectGroup>
      </SelectContent>
    </Select>
  ),
});

export const Invalid = meta.story({
  render: (args) => (
    <Field data-invalid className="w-56">
      <Label htmlFor="select-list">List</Label>
      <Select {...args}>
        <SelectTrigger id="select-list" aria-invalid className="w-full">
          <SelectValue placeholder="Choose a list" />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectItem value="home">Home</SelectItem>
            <SelectItem value="archive">Archive</SelectItem>
          </SelectGroup>
        </SelectContent>
      </Select>
      <FieldDescription>Where this item will live.</FieldDescription>
      <FieldError>Choose a list for this item.</FieldError>
    </Field>
  ),
});

export const Open = meta.story({
  render: (args) => (
    <div className="h-56">
      <Select {...args} defaultOpen items={priorities} defaultValue="high">
        <SelectTrigger aria-label="Priority" className="w-44">
          <SelectValue />
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          <SelectGroup>
            {priorities.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  ),
});
