import preview from "../../.storybook/preview";
import { Badge } from "./badge";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "./table";

type Status = "todo" | "in-progress" | "done" | "overdue";

type Item = {
  id: string;
  title: string;
  due: string;
  status: Status;
};

const items: Item[] = [
  { id: "R-101", title: "Update documentation", due: "Dec 18", status: "in-progress" },
  { id: "R-102", title: "Send report to Alex", due: "Dec 12", status: "overdue" },
  { id: "R-103", title: "Schedule team review", due: "Dec 20", status: "todo" },
  { id: "R-104", title: "Review quarterly budget", due: "Dec 15", status: "done" },
  { id: "R-105", title: "Plan next release", due: "Dec 22", status: "todo" },
];

const statusLabel: Record<Status, string> = {
  todo: "Todo",
  "in-progress": "In progress",
  done: "Done",
  overdue: "Overdue",
};

const statusVariant = {
  todo: "secondary",
  "in-progress": "info",
  done: "success",
  overdue: "destructive",
} as const;

const meta = preview.meta({
  title: "Display/Table",
  component: Table,
  decorators: [
    (Story) => (
      <div className="w-[36rem]">
        <Story />
      </div>
    ),
  ],
});

export const Rows = meta.story({
  render: (args) => (
    <Table {...args}>
      <TableCaption>Items for this week</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>ID</TableHead>
          <TableHead>Item</TableHead>
          <TableHead>Due</TableHead>
          <TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => (
          <TableRow key={item.id}>
            <TableCell className="font-medium">{item.id}</TableCell>
            <TableCell>{item.title}</TableCell>
            <TableCell>{item.due}</TableCell>
            <TableCell>
              <Badge variant={statusVariant[item.status]}>
                {statusLabel[item.status]}
              </Badge>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  ),
});

export const WithFooter = meta.story({
  render: () => (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Item</TableHead>
          <TableHead className="text-right">Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => (
          <TableRow key={item.id}>
            <TableCell>{item.title}</TableCell>
            <TableCell className="text-right">
              <Badge variant={statusVariant[item.status]}>
                {statusLabel[item.status]}
              </Badge>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell>Total</TableCell>
          <TableCell className="text-right">{items.length} items</TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  ),
});

export const SelectedRow = meta.story({
  render: () => (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead>When</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell>Weekly review</TableCell>
          <TableCell>Sunday, 18:00</TableCell>
        </TableRow>
        <TableRow data-state="selected">
          <TableCell>Team sync</TableCell>
          <TableCell>Every Monday, 9:00</TableCell>
        </TableRow>
        <TableRow>
          <TableCell>Backup</TableCell>
          <TableCell>Daily, 8:00</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  ),
});
