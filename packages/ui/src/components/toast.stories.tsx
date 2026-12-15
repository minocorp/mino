import { fn } from "storybook/test";

import preview from "../../.storybook/preview";
import { Button } from "./button";
import { Toaster, toast } from "./toast";

const meta = preview.meta({
  title: "Overlays/Toast",
  component: Toaster,
  decorators: [
    (Story) => (
      <Toaster>
        <Story />
      </Toaster>
    ),
  ],
});

export const Default = meta.story({
  render: () => (
    <Button
      variant="outline"
      onClick={() =>
        toast.add({
          title: "Changes saved",
          description: "Your changes were saved successfully.",
        })
      }
    >
      Show toast
    </Button>
  ),
});

export const Types = meta.story({
  render: () => (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="outline"
        onClick={() =>
          toast.add({
            type: "success",
            title: "Upload complete",
            description: "Export is done.",
          })
        }
      >
        Success
      </Button>
      <Button
        variant="outline"
        onClick={() =>
          toast.add({
            type: "error",
            title: "Could not sync files",
            description: "Check your connection and try again.",
          })
        }
      >
        Error
      </Button>
      <Button
        variant="outline"
        onClick={() =>
          toast.add({
            type: "warning",
            title: "Storage almost full",
            description: "Storage is using 92% of its space.",
          })
        }
      >
        Warning
      </Button>
      <Button
        variant="outline"
        onClick={() =>
          toast.add({
            type: "info",
            title: "Weekly review is ready",
            description: "3 items carried over from last week.",
          })
        }
      >
        Info
      </Button>
    </div>
  ),
});

export const WithAction = meta.story({
  render: () => {
    const onUndo = fn();
    return (
      <Button
        variant="outline"
        onClick={() =>
          toast.add({
            type: "success",
            title: "Item archived",
            description: "Quarterly report",
            actionProps: { children: "Undo", onClick: onUndo },
          })
        }
      >
        Archive item
      </Button>
    );
  },
});

export const Promise = meta.story({
  render: () => (
    <Button
      variant="outline"
      onClick={() =>
        toast.promise(new globalThis.Promise<void>((resolve) => setTimeout(resolve, 1500)), {
          loading: "Syncing files...",
          success: "Files are up to date",
          error: "Sync failed",
        })
      }
    >
      Sync files
    </Button>
  ),
});
