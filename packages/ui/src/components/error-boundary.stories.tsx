import { expect } from "storybook/test";

import preview from "../../.storybook/preview";
import { Alert, AlertDescription, AlertTitle } from "./alert";
import { Button } from "./button";
import { ErrorBoundary } from "./error-boundary";

function Broken(): never {
  throw new Error("The reply could not be read");
}

const meta = preview.meta({
  title: "Feedback/ErrorBoundary",
  component: ErrorBoundary,
  args: {
    fallback: (error: unknown, retry: () => void) => (
      <Alert variant="destructive" className="w-sm">
        <AlertTitle>This part could not be shown</AlertTitle>
        <AlertDescription className="flex flex-col items-start gap-3">
          {error instanceof Error ? error.message : String(error)}
          <Button size="sm" variant="outline" onClick={retry}>
            Try again
          </Button>
        </AlertDescription>
      </Alert>
    ),
    children: <p className="text-sm">Everything rendered fine.</p>,
  },
});

export const Default = meta.story();

export const Failed = meta.story({
  args: { children: <Broken /> },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("The reply could not be read")).toBeVisible();
  },
});
