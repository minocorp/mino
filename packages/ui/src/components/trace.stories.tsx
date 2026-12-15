import {
  CheckIcon,
  CircleDashedIcon,
  FileIcon,
  PencilIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { useState } from "react";

import preview from "../../.storybook/preview";
import { Spinner } from "./spinner";
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "./trace";

const meta = preview.meta({
  title: "Chat/Trace",
  component: Trace,
});

export const Default = meta.story({
  render: (args) => (
    <Trace {...args}>
      <TraceLine>
        <TraceIcon>
          <FileIcon />
        </TraceIcon>
        <TraceTitle>Read file</TraceTitle>
        <TraceDescription>notes.md</TraceDescription>
      </TraceLine>
    </Trace>
  ),
});

export const Statuses = meta.story({
  render: (args) => (
    <Trace {...args}>
      <TraceLine>
        <TraceIcon>
          <CheckIcon />
        </TraceIcon>
        <TraceTitle>Read file</TraceTitle>
        <TraceDescription>1.2s</TraceDescription>
      </TraceLine>
      <TraceLine status="running">
        <TraceIcon>
          <Spinner />
        </TraceIcon>
        <TraceTitle>Running command</TraceTitle>
      </TraceLine>
      <TraceLine status="pending">
        <TraceIcon>
          <CircleDashedIcon />
        </TraceIcon>
        <TraceTitle>Writing file</TraceTitle>
      </TraceLine>
      <TraceLine status="error">
        <TraceIcon>
          <TriangleAlertIcon />
        </TraceIcon>
        <TraceTitle>Command failed</TraceTitle>
        <TraceDescription>timeout</TraceDescription>
      </TraceLine>
    </Trace>
  ),
});

export const Collapsible = meta.story({
  render: (args) => (
    <Trace {...args}>
      <TraceCollapsible>
        <TraceCollapsibleTrigger>
          <TraceLine>
            <TraceIcon>
              <PencilIcon />
            </TraceIcon>
            <TraceTitle>Wrote file</TraceTitle>
            <TraceDescription>summary.md</TraceDescription>
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent>
          Wrote 42 lines to summary.md.
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  ),
});

export const CollapsibleOpen = meta.story({
  render: (args) => (
    <Trace {...args}>
      <TraceCollapsible defaultOpen>
        <TraceCollapsibleTrigger>
          <TraceLine>
            <TraceIcon>
              <FileIcon />
            </TraceIcon>
            <TraceTitle>Read file</TraceTitle>
            <TraceDescription>3 files</TraceDescription>
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent>
          <ul className="list-disc pl-4">
            <li>notes.md</li>
            <li>summary.md</li>
            <li>outline.md</li>
          </ul>
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  ),
});

export const CollapsibleError = meta.story({
  render: (args) => (
    <Trace {...args}>
      <TraceCollapsible>
        <TraceCollapsibleTrigger>
          <TraceLine status="error">
            <TraceIcon>
              <TriangleAlertIcon />
            </TraceIcon>
            <TraceTitle>Command failed</TraceTitle>
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent>
          The command did not finish within 30 seconds.
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  ),
});

export const Controlled = meta.story({
  render: function Render(args) {
    const [open, setOpen] = useState(false);

    return (
      <Trace {...args}>
        <TraceCollapsible open={open} onOpenChange={setOpen}>
          <TraceCollapsibleTrigger>
            <TraceLine>
              <TraceIcon>
                <PencilIcon />
              </TraceIcon>
              <TraceTitle>{open ? "Hide details" : "Show details"}</TraceTitle>
            </TraceLine>
          </TraceCollapsibleTrigger>
          <TraceCollapsibleContent>
            Checked 4 files and found no duplicates.
          </TraceCollapsibleContent>
        </TraceCollapsible>
      </Trace>
    );
  },
});

export const AsLink = meta.story({
  render: (args) => (
    <Trace {...args}>
      <a href="#file">
        <TraceLine>
          <TraceIcon>
            <FileIcon />
          </TraceIcon>
          <TraceTitle>Read file notes.md</TraceTitle>
        </TraceLine>
      </a>
    </Trace>
  ),
});
