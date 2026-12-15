import preview from "../../.storybook/preview";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "./resizable";

const meta = preview.meta({
  title: "Layout/Resizable",
  component: ResizablePanelGroup,
});

export const Horizontal = meta.story({
  render: () => (
    <ResizablePanelGroup
      orientation="horizontal"
      className="h-48 w-[32rem] rounded-lg border"
    >
      <ResizablePanel defaultSize="30%" minSize="15%">
        <div className="flex h-full items-center justify-center p-4 text-sm">
          Sidebar
        </div>
      </ResizablePanel>
      <ResizableHandle withHandle />
      <ResizablePanel defaultSize="70%">
        <div className="flex h-full items-center justify-center p-4 text-sm">
          Message preview
        </div>
      </ResizablePanel>
    </ResizablePanelGroup>
  ),
});

export const Vertical = meta.story({
  render: () => (
    <ResizablePanelGroup
      orientation="vertical"
      className="h-64 w-80 rounded-lg border"
    >
      <ResizablePanel defaultSize="40%">
        <div className="flex h-full items-center justify-center p-4 text-sm">
          Today
        </div>
      </ResizablePanel>
      <ResizableHandle withHandle />
      <ResizablePanel defaultSize="60%">
        <div className="flex h-full items-center justify-center p-4 text-sm">
          Upcoming
        </div>
      </ResizablePanel>
    </ResizablePanelGroup>
  ),
});

export const ThreePanes = meta.story({
  render: () => (
    <ResizablePanelGroup
      orientation="horizontal"
      className="h-56 w-[40rem] rounded-lg border"
    >
      <ResizablePanel defaultSize="20%" minSize="10%">
        <div className="flex h-full items-center justify-center p-4 text-sm">
          Folders
        </div>
      </ResizablePanel>
      <ResizableHandle />
      <ResizablePanel defaultSize="40%">
        <ResizablePanelGroup orientation="vertical">
          <ResizablePanel defaultSize="50%">
            <div className="flex h-full items-center justify-center p-4 text-sm">
              Content
            </div>
          </ResizablePanel>
          <ResizableHandle withHandle />
          <ResizablePanel defaultSize="50%">
            <div className="flex h-full items-center justify-center p-4 text-sm">
              Details
            </div>
          </ResizablePanel>
        </ResizablePanelGroup>
      </ResizablePanel>
      <ResizableHandle withHandle />
      <ResizablePanel defaultSize="40%">
        <div className="flex h-full items-center justify-center p-4 text-sm">
          Details
        </div>
      </ResizablePanel>
    </ResizablePanelGroup>
  ),
});
