import { ChevronsUpDownIcon } from "lucide-react";

import preview from "../../.storybook/preview";
import { Button } from "./button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "./collapsible";

const meta = preview.meta({
  title: "Layout/Collapsible",
  component: Collapsible,
  decorators: [
    (Story) => (
      <div className="w-80">
        <Story />
      </div>
    ),
  ],
});

export const Default = meta.story({
  render: (args) => (
    <Collapsible {...args} className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-4">
        <h4 className="text-sm font-medium">Recent files</h4>
        <CollapsibleTrigger
          render={
            <Button variant="ghost" size="icon-sm" aria-label="Toggle files" />
          }
        >
          <ChevronsUpDownIcon />
        </CollapsibleTrigger>
      </div>
      <div className="rounded-md border px-3 py-2 text-sm">Project brief</div>
      <CollapsibleContent className="flex flex-col gap-2">
        <div className="rounded-md border px-3 py-2 text-sm">
          Meeting notes
        </div>
        <div className="rounded-md border px-3 py-2 text-sm">
          Design review
        </div>
      </CollapsibleContent>
    </Collapsible>
  ),
});

export const DefaultOpen = meta.story({
  render: (args) => (
    <Collapsible {...args} defaultOpen className="flex flex-col gap-2">
      <CollapsibleTrigger render={<Button variant="outline" />}>
        Show details
      </CollapsibleTrigger>
      <CollapsibleContent className="rounded-md border px-3 py-2 text-sm">
        The report is generated every Monday at 9:00.
      </CollapsibleContent>
    </Collapsible>
  ),
});

export const Disabled = meta.story({
  render: (args) => (
    <Collapsible {...args} disabled className="flex flex-col gap-2">
      <CollapsibleTrigger render={<Button variant="outline" disabled />}>
        Archived files
      </CollapsibleTrigger>
      <CollapsibleContent className="rounded-md border px-3 py-2 text-sm">
        Hidden content
      </CollapsibleContent>
    </Collapsible>
  ),
});
