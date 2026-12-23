import { FolderPlus, SlidersHorizontal } from "lucide-react";
import type { GroupBy, SortBy } from "@mino/state";

import { runCommand } from "@/commands/commands";
import { SHORTCUTS } from "@/commands/shortcuts";
import { IconButton } from "@/components/ui/button";
import { Menu, MenuDivider, MenuHeading, MenuItem, MenuSwitchItem } from "@/components/ui/menu";
import { minoStore, useMino } from "@/state/store";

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
        keys={SHORTCUTS["add-project"]}
        size="sm"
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
    <Menu
      align="end"
      className="w-46"
      trigger={
        <IconButton label="Customize Sidebar" size="sm">
          <SlidersHorizontal />
        </IconButton>
      }
    >
      <MenuHeading>Group by</MenuHeading>
      {GROUPINGS.map(({ value, label }) => (
        <MenuItem key={value} title={label} isChecked={groupBy === value} onClick={() => setGroupBy(value)} />
      ))}
      <MenuDivider />
      <MenuHeading>Sort by</MenuHeading>
      {SORTINGS.map(({ value, label }) => (
        <MenuItem
          key={value}
          title={label}
          disabled={groupBy === "status"}
          isChecked={sortBy === value}
          onClick={() => setSortBy(value)}
        />
      ))}
      <MenuDivider />
      <MenuSwitchItem title="Show Archived" checked={showArchived} onCheckedChange={setShowArchived} />
    </Menu>
  );
}
