import { ListFilterIcon } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@mino/ui/components/dropdown-menu";

import { IconButton } from "../icon-button";
import { useStore, useWorkspace } from "../use-workspace";

import type { Grouping } from "./list";

const GROUPINGS: Record<Grouping, string> = {
  none: "None",
  status: "Status",
  project: "Project",
  host: "Host",
};

export function GroupingMenu() {
  const { grouping } = useWorkspace();
  const current = useStore(grouping);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<IconButton label="List options" />}>
        <ListFilterIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-58">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Group by</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={current} onValueChange={(value: Grouping) => grouping.set(value)}>
            {Object.entries(GROUPINGS).map(([value, label]) => (
              <DropdownMenuRadioItem key={value} value={value} closeOnClick>
                {label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
