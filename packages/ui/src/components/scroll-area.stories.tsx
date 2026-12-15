import preview from "../../.storybook/preview";
import { ScrollArea, ScrollBar } from "./scroll-area";
import { Separator } from "./separator";

const notes = [
  "Review the quarterly report",
  "Update the team calendar",
  "Send report to Alex",
  "Archive old documents",
  "Prepare the weekly summary",
  "Check budget figures",
  "Share meeting notes",
  "Back up project files",
  "Remove unused assets",
  "Plan the next release",
  "Update the style guide",
  "Reply to feedback",
];

const meta = preview.meta({
  title: "Layout/ScrollArea",
  component: ScrollArea,
});

export const Vertical = meta.story({
  render: (args) => (
    <ScrollArea {...args} className="h-72 w-64 rounded-md border">
      <div className="p-4">
        <h4 className="mb-3 text-sm font-medium">Notes</h4>
        {notes.map((note) => (
          <div key={note}>
            <div className="text-sm">{note}</div>
            <Separator className="my-2" />
          </div>
        ))}
      </div>
    </ScrollArea>
  ),
});

export const Horizontal = meta.story({
  render: (args) => (
    <ScrollArea {...args} className="w-80 rounded-md border whitespace-nowrap">
      <div className="flex w-max gap-3 p-4">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun", "Next Mon"].map(
          (day) => (
            <div
              key={day}
              className="flex h-20 w-28 shrink-0 items-center justify-center rounded-md bg-muted text-sm"
            >
              {day}
            </div>
          )
        )}
      </div>
      <ScrollBar orientation="horizontal" />
    </ScrollArea>
  ),
});
