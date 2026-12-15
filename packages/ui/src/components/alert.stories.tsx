import {
  AlertTriangleIcon,
  BellIcon,
  CheckCircle2Icon,
  InfoIcon,
  XCircleIcon,
} from "lucide-react";

import preview from "../../.storybook/preview";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "./alert";
import { Button } from "./button";

const meta = preview.meta({
  title: "Display/Alert",
  component: Alert,
  argTypes: {
    variant: {
      control: "select",
      options: ["default", "destructive", "success", "warning", "info"],
    },
  },
  decorators: [
    (Story) => (
      <div className="w-[28rem]">
        <Story />
      </div>
    ),
  ],
});

export const Default = meta.story({
  render: (args) => (
    <Alert {...args}>
      <BellIcon />
      <AlertTitle>Changes saved</AlertTitle>
      <AlertDescription>
        Your profile was updated successfully.
      </AlertDescription>
    </Alert>
  ),
});

export const Variants = meta.story({
  render: () => (
    <div className="flex flex-col gap-3">
      <Alert variant="default">
        <BellIcon />
        <AlertTitle>Default</AlertTitle>
        <AlertDescription>You have 3 new notifications.</AlertDescription>
      </Alert>
      <Alert variant="destructive">
        <XCircleIcon />
        <AlertTitle>Sync failed</AlertTitle>
        <AlertDescription>
          Your changes could not be saved. Check your connection and try
          again.
        </AlertDescription>
      </Alert>
      <Alert variant="success">
        <CheckCircle2Icon />
        <AlertTitle>Upload complete</AlertTitle>
        <AlertDescription>
          "report.pdf" was uploaded successfully.
        </AlertDescription>
      </Alert>
      <Alert variant="warning">
        <AlertTriangleIcon />
        <AlertTitle>Storage almost full</AlertTitle>
        <AlertDescription>
          You have used 95% of your available storage.
        </AlertDescription>
      </Alert>
      <Alert variant="info">
        <InfoIcon />
        <AlertTitle>New version available</AlertTitle>
        <AlertDescription>
          Refresh the page to get the latest updates.
        </AlertDescription>
      </Alert>
    </div>
  ),
});

export const WithAction = meta.story({
  render: () => (
    <Alert variant="warning">
      <AlertTriangleIcon />
      <AlertTitle>Payment overdue</AlertTitle>
      <AlertDescription>Your subscription payment is 2 days late.</AlertDescription>
      <AlertAction>
        <Button size="xs" variant="outline">
          Review
        </Button>
      </AlertAction>
    </Alert>
  ),
});

export const TitleOnly = meta.story({
  render: () => (
    <Alert variant="info">
      <InfoIcon />
      <AlertTitle>Notifications are paused until tomorrow</AlertTitle>
    </Alert>
  ),
});
