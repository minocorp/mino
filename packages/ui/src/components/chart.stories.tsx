import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  XAxis,
  YAxis,
} from "recharts";

import preview from "../../.storybook/preview";
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "./chart";

const weekly = [
  { day: "Mon", completed: 6, created: 8, archived: 2 },
  { day: "Tue", completed: 9, created: 7, archived: 1 },
  { day: "Wed", completed: 5, created: 9, archived: 4 },
  { day: "Thu", completed: 11, created: 6, archived: 2 },
  { day: "Fri", completed: 8, created: 5, archived: 3 },
  { day: "Sat", completed: 3, created: 2, archived: 1 },
  { day: "Sun", completed: 4, created: 3, archived: 0 },
];

const config = {
  completed: { label: "Completed", color: "var(--chart-1)" },
  created: { label: "Created", color: "var(--chart-2)" },
  archived: { label: "Archived", color: "var(--chart-3)" },
} satisfies ChartConfig;

const categories = [
  { category: "Work", items: 14, fill: "var(--chart-1)" },
  { category: "Health", items: 6, fill: "var(--chart-2)" },
  { category: "Home", items: 9, fill: "var(--chart-3)" },
  { category: "Finance", items: 4, fill: "var(--chart-4)" },
  { category: "Travel", items: 7, fill: "var(--chart-5)" },
];

const categoryConfig = {
  items: { label: "Items" },
  Work: { label: "Work", color: "var(--chart-1)" },
  Health: { label: "Health", color: "var(--chart-2)" },
  Home: { label: "Home", color: "var(--chart-3)" },
  Finance: { label: "Finance", color: "var(--chart-4)" },
  Travel: { label: "Travel", color: "var(--chart-5)" },
} satisfies ChartConfig;

const meta = preview.meta({
  title: "Display/Chart",
  component: ChartContainer,
  decorators: [
    (Story) => (
      <div className="w-[36rem]">
        <Story />
      </div>
    ),
  ],
});

export const AreaChartStory = meta.story({
  name: "Area",
  render: () => (
    <ChartContainer config={config} className="aspect-video w-full">
      <AreaChart accessibilityLayer data={weekly} margin={{ left: 12, right: 12 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={8} />
        <ChartTooltip cursor={false} content={<ChartTooltipContent indicator="line" />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Area
          dataKey="created"
          type="natural"
          fill="var(--color-created)"
          fillOpacity={0.3}
          stroke="var(--color-created)"
          stackId="a"
        />
        <Area
          dataKey="completed"
          type="natural"
          fill="var(--color-completed)"
          fillOpacity={0.4}
          stroke="var(--color-completed)"
          stackId="a"
        />
      </AreaChart>
    </ChartContainer>
  ),
});

export const BarChartStory = meta.story({
  name: "Bar",
  render: () => (
    <ChartContainer config={config} className="aspect-video w-full">
      <BarChart accessibilityLayer data={weekly}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={8} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar dataKey="completed" fill="var(--color-completed)" radius={4} />
        <Bar dataKey="created" fill="var(--color-created)" radius={4} />
        <Bar dataKey="archived" fill="var(--color-archived)" radius={4} />
      </BarChart>
    </ChartContainer>
  ),
});

export const HorizontalBars = meta.story({
  name: "Horizontal bars by category",
  render: () => (
    <ChartContainer config={categoryConfig} className="aspect-video w-full">
      <BarChart accessibilityLayer data={categories} layout="vertical" margin={{ left: 8 }}>
        <CartesianGrid horizontal={false} />
        <YAxis
          dataKey="category"
          type="category"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
        />
        <XAxis dataKey="items" type="number" hide />
        <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel />} />
        <Bar dataKey="items" radius={4} />
      </BarChart>
    </ChartContainer>
  ),
});

export const ThemeColors = meta.story({
  name: "Theme-specific colors",
  render: () => (
    <ChartContainer
      config={{
        completed: {
          label: "Completed",
          theme: { light: "var(--chart-1)", dark: "var(--chart-5)" },
        },
      }}
      className="aspect-video w-full"
    >
      <BarChart accessibilityLayer data={weekly}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={8} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Bar dataKey="completed" fill="var(--color-completed)" radius={4} />
      </BarChart>
    </ChartContainer>
  ),
});
