import { FileIcon, FolderIcon, HomeIcon } from "lucide-react";

import preview from "../../.storybook/preview";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs";

const meta = preview.meta({
  title: "Layout/Tabs",
  component: Tabs,
  args: { defaultValue: "home" },
  argTypes: {
    orientation: { control: "select", options: ["horizontal", "vertical"] },
  },
});

export const Default = meta.story({
  render: (args) => (
    <Tabs {...args} className="w-96">
      <TabsList>
        <TabsTrigger value="home">Home</TabsTrigger>
        <TabsTrigger value="projects">Projects</TabsTrigger>
        <TabsTrigger value="documents">Documents</TabsTrigger>
      </TabsList>
      <TabsContent value="home">12 new updates are available.</TabsContent>
      <TabsContent value="projects">3 projects are active.</TabsContent>
      <TabsContent value="documents">48 documents are stored.</TabsContent>
    </Tabs>
  ),
});

export const Line = meta.story({
  render: (args) => (
    <Tabs {...args} className="w-96">
      <TabsList variant="line">
        <TabsTrigger value="home">Home</TabsTrigger>
        <TabsTrigger value="projects">Projects</TabsTrigger>
        <TabsTrigger value="documents">Documents</TabsTrigger>
      </TabsList>
      <TabsContent value="home">12 new updates are available.</TabsContent>
      <TabsContent value="projects">3 projects are active.</TabsContent>
      <TabsContent value="documents">48 documents are stored.</TabsContent>
    </Tabs>
  ),
});

export const Vertical = meta.story({
  render: (args) => (
    <Tabs {...args} orientation="vertical" className="w-96">
      <TabsList>
        <TabsTrigger value="home">Home</TabsTrigger>
        <TabsTrigger value="projects">Projects</TabsTrigger>
        <TabsTrigger value="documents">Documents</TabsTrigger>
      </TabsList>
      <TabsContent value="home">12 new updates are available.</TabsContent>
      <TabsContent value="projects">3 projects are active.</TabsContent>
      <TabsContent value="documents">48 documents are stored.</TabsContent>
    </Tabs>
  ),
});

export const WithIcons = meta.story({
  render: (args) => (
    <Tabs {...args} className="w-96">
      <TabsList>
        <TabsTrigger value="home">
          <HomeIcon />
          Home
        </TabsTrigger>
        <TabsTrigger value="projects">
          <FolderIcon />
          Projects
        </TabsTrigger>
        <TabsTrigger value="documents">
          <FileIcon />
          Documents
        </TabsTrigger>
      </TabsList>
      <TabsContent value="home">Home content</TabsContent>
      <TabsContent value="projects">Projects content</TabsContent>
      <TabsContent value="documents">Documents content</TabsContent>
    </Tabs>
  ),
});

export const Disabled = meta.story({
  render: (args) => (
    <Tabs {...args} className="w-96">
      <TabsList>
        <TabsTrigger value="home">Home</TabsTrigger>
        <TabsTrigger value="projects">Projects</TabsTrigger>
        <TabsTrigger value="archive" disabled>
          Archive
        </TabsTrigger>
      </TabsList>
      <TabsContent value="home">Home content</TabsContent>
      <TabsContent value="projects">Projects content</TabsContent>
      <TabsContent value="archive">Archive content</TabsContent>
    </Tabs>
  ),
});
