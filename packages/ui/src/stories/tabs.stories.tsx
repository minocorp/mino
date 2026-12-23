import type { Meta, StoryObj } from "@storybook/react-vite";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@mino/ui/components/tabs";

function Example({ variant }: { variant: "default" | "line" }) {
  return (
    <Tabs defaultValue="changes" className="w-80">
      <TabsList variant={variant}>
        <TabsTrigger value="changes">Changes</TabsTrigger>
        <TabsTrigger value="terminal">Terminal</TabsTrigger>
        <TabsTrigger value="preview" disabled>
          Preview
        </TabsTrigger>
      </TabsList>
      <TabsContent value="changes">3 files changed</TabsContent>
      <TabsContent value="terminal">No terminal is open</TabsContent>
    </Tabs>
  );
}

const meta: Meta = { title: "Components/Tabs" };
export default meta;

export const Default: StoryObj = { render: () => <Example variant="default" /> };
export const Line: StoryObj = { render: () => <Example variant="line" /> };
