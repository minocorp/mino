import { FolderPlus, SlidersHorizontal } from "lucide-react";
import type { GroupBy, SortBy } from "@mino/state";

import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@mino/ui/components/dropdown-menu";
import { bridgeSync } from "@/shared/api/bridge";
import { formatShortcut } from "@/shared/config/shortcuts";
import { runCommand } from "@/shared/model/commands";
import { minoStore, useMino } from "@/shared/model/store";
import { IconButton } from "@/shared/ui/IconButton";

const GROUPINGS: Array<{ value: GroupBy; label: string }> = [
  { value: "status", label: "Status" },
  { value: "project", label: "Project" },
  { value: "host", label: "Host" },
  { value: "none", label: "None" },
];

const SORTINGS: Array<{ value: SortBy; label: string }> = [
  { value: "updated", label: "Updated" },
  { value: "name", label: "Name" },
];

export function SidebarActions() {
  return (
    <>
      <IconButton
        label="Add Project"
        keys={formatShortcut("add-project", bridgeSync().platform)}
        size="icon-xs"
        onClick={() => runCommand("add-project")}
      >
        <FolderPlus />
      </IconButton>
      <CustomizeMenu />
    </>
  );
}

function CustomizeMenu() {
  const groupBy = useMino((s) => s.groupBy);
  const sortBy = useMino((s) => s.sortBy);
  const showArchived = useMino((s) => s.showArchived);
  const { setGroupBy, setSortBy, setShowArchived } = minoStore.getState();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <IconButton label="Customize Sidebar" size="icon-xs">
            <SlidersHorizontal />
          </IconButton>
        }
      />
      <DropdownMenuContent align="end" className="w-46">
        <DropdownMenuRadioGroup value={groupBy} onValueChange={setGroupBy}>
          <DropdownMenuLabel>Group by</DropdownMenuLabel>
          {GROUPINGS.map(({ value, label }) => (
            <DropdownMenuRadioItem key={value} value={value} closeOnClick>
              {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup value={sortBy} disabled={groupBy === "status"} onValueChange={setSortBy}>
          <DropdownMenuLabel>Sort by</DropdownMenuLabel>
          {SORTINGS.map(({ value, label }) => (
            <DropdownMenuRadioItem key={value} value={value} closeOnClick>
              {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem checked={showArchived} onCheckedChange={setShowArchived}>
          Show Archived
        </DropdownMenuCheckboxItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
