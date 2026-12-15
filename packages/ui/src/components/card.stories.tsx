import { MoreHorizontalIcon } from "lucide-react";

import preview from "../../.storybook/preview";
import { Badge } from "./badge";
import { Button } from "./button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "./card";

const meta = preview.meta({
  title: "Display/Card",
  component: Card,
  argTypes: { size: { control: "select", options: ["default", "sm"] } },
  decorators: [
    (Story) => (
      <div className="w-96">
        <Story />
      </div>
    ),
  ],
});

export const Default = meta.story({
  render: (args) => (
    <Card {...args}>
      <CardHeader>
        <CardTitle>Overview</CardTitle>
        <CardDescription>3 projects and 2 updates are waiting.</CardDescription>
      </CardHeader>
      <CardContent>
        <p>Review the quarterly budget, update the roadmap, and share the notes.</p>
      </CardContent>
      <CardFooter className="gap-2">
        <Button>Open projects</Button>
        <Button variant="outline">Dismiss</Button>
      </CardFooter>
    </Card>
  ),
});

export const Small = meta.story({
  render: () => (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Next event</CardTitle>
        <CardDescription>Team sync, Sunday at 18:00</CardDescription>
      </CardHeader>
      <CardFooter>
        <Button size="sm" variant="outline">
          Reschedule
        </Button>
      </CardFooter>
    </Card>
  ),
});

export const WithAction = meta.story({
  render: () => (
    <Card>
      <CardHeader>
        <CardTitle>Weekly report</CardTitle>
        <CardDescription>Every Friday at 16:00</CardDescription>
        <CardAction>
          <Button variant="ghost" size="icon-sm" aria-label="More options">
            <MoreHorizontalIcon />
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        <div className="flex gap-2">
          <Badge variant="info">Recurring</Badge>
          <Badge variant="secondary">Work</Badge>
        </div>
      </CardContent>
    </Card>
  ),
});

export const WithBorders = meta.story({
  render: () => (
    <Card>
      <CardHeader className="border-b">
        <CardTitle>Profile</CardTitle>
        <CardDescription>Your account details</CardDescription>
      </CardHeader>
      <CardContent>
        <p>Prefers morning meetings.</p>
        <p>Language: English.</p>
        <p>Time zone: UTC+0.</p>
      </CardContent>
      <CardFooter className="border-t">
        <Button variant="link" className="px-0">
          Manage profile
        </Button>
      </CardFooter>
    </Card>
  ),
});
