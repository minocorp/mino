import type { Meta, StoryObj } from "@storybook/react-vite";
import { ChevronRight, Folder } from "lucide-react";

import { Button } from "@mino/ui/components/button";
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@mino/ui/components/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@mino/ui/components/collapsible";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@mino/ui/components/item";
import { ScrollArea } from "@mino/ui/components/scroll-area";
import { Separator } from "@mino/ui/components/separator";

const PROJECTS = ["mino", "shop", "website"];

const meta: Meta = { title: "Components/Layout" };
export default meta;

export const CardStory: StoryObj = {
  name: "Card",
  render: () => (
    <Card className="w-96">
      <CardHeader>
        <CardTitle>Remote access</CardTitle>
        <CardDescription>Reach this computer over Tailscale.</CardDescription>
        <CardAction>
          <Button variant="outline" size="sm">
            Turn on
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>Other devices on your tailnet can open sessions here.</CardContent>
      <CardFooter className="text-muted-foreground">Not connected</CardFooter>
    </Card>
  ),
};

export const Items: StoryObj = {
  render: () => (
    <ItemGroup className="w-96">
      {PROJECTS.map((name) => (
        <Item key={name} role="listitem" variant="outline" size="sm">
          <ItemMedia variant="icon">
            <Folder />
          </ItemMedia>
          <ItemContent>
            <ItemTitle>{name}</ItemTitle>
            <ItemDescription>~/Projects/{name}</ItemDescription>
          </ItemContent>
          <ItemActions>
            <Button size="sm">Add</Button>
          </ItemActions>
        </Item>
      ))}
    </ItemGroup>
  ),
};

export const Collapsing: StoryObj = {
  render: () => (
    <Collapsible className="w-72">
      <CollapsibleTrigger render={<Button variant="ghost" className="group" />}>
        <ChevronRight className="transition-transform group-aria-expanded:rotate-90" />
        Read 4 files
      </CollapsibleTrigger>
      <CollapsibleContent className="pt-1 pl-9 text-muted-foreground">src/daemon.rs</CollapsibleContent>
    </Collapsible>
  ),
};

export const Scrolling: StoryObj = {
  render: () => (
    <ScrollArea className="h-40 w-56 rounded-lg border">
      <div className="p-3">
        {Array.from({ length: 20 }, (_, index) => (
          <div key={index}>
            <div className="py-1.5">Session {index + 1}</div>
            <Separator />
          </div>
        ))}
      </div>
    </ScrollArea>
  ),
};
