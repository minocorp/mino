import { useState } from "react";
import type { DateRange } from "react-day-picker";
import { fn } from "storybook/test";

import preview from "../../.storybook/preview";
import { Calendar } from "./calendar";

const month = new Date(2026, 11, 1);

const meta = preview.meta({
  title: "Inputs/Calendar",
  component: Calendar,
  args: { mode: "single", defaultMonth: month },
  argTypes: {
    captionLayout: { control: "select", options: ["label", "dropdown", "dropdown-months", "dropdown-years"] },
    showOutsideDays: { control: "boolean" },
    showWeekNumber: { control: "boolean" },
    numberOfMonths: { control: "number" },
    buttonVariant: {
      control: "select",
      options: ["default", "secondary", "outline", "ghost", "destructive", "link"],
    },
  },
});

function SingleExample() {
  const [selected, setSelected] = useState<Date | undefined>(new Date(2026, 11, 15));
  return <Calendar mode="single" defaultMonth={month} selected={selected} onSelect={setSelected} className="rounded-md border" />;
}

function RangeExample() {
  const [selected, setSelected] = useState<DateRange | undefined>({
    from: new Date(2026, 11, 18),
    to: new Date(2026, 11, 24),
  });
  return (
    <Calendar
      mode="range"
      defaultMonth={month}
      selected={selected}
      onSelect={setSelected}
      numberOfMonths={2}
      className="rounded-md border"
    />
  );
}

function MultipleExample() {
  const [selected, setSelected] = useState<Date[] | undefined>([
    new Date(2026, 11, 8),
    new Date(2026, 11, 15),
    new Date(2026, 11, 22),
  ]);
  return <Calendar mode="multiple" defaultMonth={month} selected={selected} onSelect={setSelected} className="rounded-md border" />;
}

export const Default = meta.story({
  render: (args) => <Calendar {...args} className="rounded-md border" />,
});

export const Single = meta.story({ render: () => <SingleExample /> });

export const Range = meta.story({ render: () => <RangeExample /> });

export const Multiple = meta.story({ render: () => <MultipleExample /> });

export const DropdownCaption = meta.story({
  args: { captionLayout: "dropdown", startMonth: new Date(2024, 0), endMonth: new Date(2028, 11) },
  render: (args) => <Calendar {...args} className="rounded-md border" />,
});

export const WeekNumbers = meta.story({
  render: (args) => <Calendar {...args} showWeekNumber className="rounded-md border" />,
});

export const HiddenOutsideDays = meta.story({
  render: (args) => <Calendar {...args} showOutsideDays={false} className="rounded-md border" />,
});

export const DisabledDays = meta.story({
  render: (args) => (
    <Calendar
      {...args}
      onSelect={fn()}
      disabled={[{ before: new Date(2026, 11, 10) }, { dayOfWeek: [0, 6] }]}
      className="rounded-md border"
    />
  ),
});
