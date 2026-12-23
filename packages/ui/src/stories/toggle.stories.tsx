import type { Meta, StoryObj } from "@storybook/react-vite";
import { WrapText } from "lucide-react";

import { Toggle } from "@mino/ui/components/toggle";
import { ToggleGroup, ToggleGroupItem } from "@mino/ui/components/toggle-group";

const meta: Meta = { title: "Components/Toggle" };
export default meta;

export const Single: StoryObj = {
  render: () => (
    <Toggle aria-label="Wrap long lines">
      <WrapText />
    </Toggle>
  ),
};

export const Group: StoryObj = {
  render: () => (
    <ToggleGroup aria-label="Theme" variant="outline" size="sm" spacing={0} defaultValue={["system"]}>
      <ToggleGroupItem value="system">System</ToggleGroupItem>
      <ToggleGroupItem value="light">Light</ToggleGroupItem>
      <ToggleGroupItem value="dark">Dark</ToggleGroupItem>
    </ToggleGroup>
  ),
};
