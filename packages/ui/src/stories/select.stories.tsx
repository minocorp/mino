import type { Meta, StoryObj } from "@storybook/react-vite";

import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from "@mino/ui/components/combobox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@mino/ui/components/select";

const EDITORS = { cursor: "Cursor", vscode: "VS Code", zed: "Zed" };
const BRANCHES = ["main", "feat/ui", "fix/daemon-restart", "chore/tokens"];

const meta: Meta = { title: "Components/Select" };
export default meta;

export const Menu: StoryObj = {
  render: () => (
    <Select items={EDITORS} defaultValue="zed">
      <SelectTrigger aria-label="External editor" className="w-44">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {Object.entries(EDITORS).map(([value, label]) => (
          <SelectItem key={value} value={value}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  ),
};

export const Searchable: StoryObj = {
  render: () => (
    <Combobox items={BRANCHES}>
      <ComboboxInput aria-label="Branch" placeholder="Search branches…" className="w-60" />
      <ComboboxContent>
        <ComboboxEmpty>No matching branches</ComboboxEmpty>
        <ComboboxList>
          {(branch: string) => (
            <ComboboxItem key={branch} value={branch}>
              {branch}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  ),
};
