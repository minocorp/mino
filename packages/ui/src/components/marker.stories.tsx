import { CalendarIcon, SparklesIcon } from "lucide-react";

import preview from "../../.storybook/preview";
import { Marker, MarkerContent, MarkerIcon } from "./marker";

const meta = preview.meta({
  title: "Chat/Marker",
  component: Marker,
  argTypes: {
    variant: { control: "select", options: ["default", "separator", "border"] },
  },
  args: { variant: "default" },
});

export const Default = meta.story({
  render: (args) => (
    <Marker {...args}>
      <MarkerContent>Today</MarkerContent>
    </Marker>
  ),
});

export const Variants = meta.story({
  render: (args) => (
    <div className="flex flex-col gap-6">
      <Marker {...args} variant="default">
        <MarkerContent>Default marker</MarkerContent>
      </Marker>
      <Marker {...args} variant="separator">
        <MarkerContent>Separator marker</MarkerContent>
      </Marker>
      <Marker {...args} variant="border">
        <MarkerContent>Border marker</MarkerContent>
      </Marker>
    </div>
  ),
});

export const WithIcon = meta.story({
  render: (args) => (
    <div className="flex flex-col gap-6">
      <Marker {...args}>
        <MarkerIcon>
          <SparklesIcon />
        </MarkerIcon>
        <MarkerContent>Assistant summarized the document</MarkerContent>
      </Marker>
      <Marker {...args} variant="separator">
        <MarkerIcon>
          <CalendarIcon />
        </MarkerIcon>
        <MarkerContent>Monday, December 14</MarkerContent>
      </Marker>
    </div>
  ),
});

export const AsLink = meta.story({
  render: (args) => (
    <Marker {...args} render={<a href="#earlier" />}>
      <MarkerContent>Load earlier messages</MarkerContent>
    </Marker>
  ),
});
