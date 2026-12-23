import type { Meta, StoryObj } from "@storybook/react-vite";

import { Kbd, KbdGroup } from "@mino/ui/components/kbd";

const meta: Meta = { title: "Components/Kbd" };
export default meta;

export const Keys: StoryObj = {
  render: () => (
    <KbdGroup>
      <Kbd>⇧</Kbd>
      <Kbd>⌘</Kbd>
      <Kbd>O</Kbd>
    </KbdGroup>
  ),
};
