import { fn } from "storybook/test";

import preview from "../../.storybook/preview";
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
  ComboboxSeparator,
  ComboboxValue,
  useComboboxAnchor,
} from "./combobox";
import { Field, FieldDescription, FieldError } from "./field";
import { Label } from "./label";

const lists = ["Documents", "Drafts", "Archive", "Projects", "Reading", "Shared"];

const groupedLists = [
  { value: "Personal", items: ["Documents", "Drafts", "Archive"] },
  { value: "Work", items: ["Projects", "Meetings", "Follow-ups"] },
];

const labels = ["urgent", "design", "finance", "research", "review", "waiting"];

const meta = preview.meta({
  title: "Inputs/Combobox",
  component: Combobox,
  decorators: [
    (Story) => (
      <div className="h-72 w-72">
        <Story />
      </div>
    ),
  ],
});

function ListItems() {
  return (
    <ComboboxContent>
      <ComboboxEmpty>No lists found.</ComboboxEmpty>
      <ComboboxList>
        {(item: string) => (
          <ComboboxItem key={item} value={item}>
            {item}
          </ComboboxItem>
        )}
      </ComboboxList>
    </ComboboxContent>
  );
}

export const Default = meta.story({
  render: () => (
    <Combobox items={lists} onValueChange={fn()}>
      <ComboboxInput aria-label="List" placeholder="Choose a list" />
      <ListItems />
    </Combobox>
  ),
});

export const WithClear = meta.story({
  render: () => (
    <Combobox items={lists} defaultValue="Drafts" onValueChange={fn()}>
      <ComboboxInput aria-label="List" placeholder="Choose a list" showClear />
      <ListItems />
    </Combobox>
  ),
});

export const NoTrigger = meta.story({
  render: () => (
    <Combobox items={lists} onValueChange={fn()}>
      <ComboboxInput aria-label="List" placeholder="Type to search" showTrigger={false} />
      <ListItems />
    </Combobox>
  ),
});

export const Groups = meta.story({
  render: () => (
    <Combobox items={groupedLists} onValueChange={fn()}>
      <ComboboxInput aria-label="List" placeholder="Move to list" />
      <ComboboxContent>
        <ComboboxEmpty>No lists found.</ComboboxEmpty>
        <ComboboxList>
          {(group: (typeof groupedLists)[number]) => (
            <ComboboxGroup key={group.value} items={group.items}>
              <ComboboxLabel>{group.value}</ComboboxLabel>
              <ComboboxCollection>
                {(item: string) => (
                  <ComboboxItem key={item} value={item}>
                    {item}
                  </ComboboxItem>
                )}
              </ComboboxCollection>
            </ComboboxGroup>
          )}
        </ComboboxList>
        <ComboboxSeparator />
      </ComboboxContent>
    </Combobox>
  ),
});

export const Disabled = meta.story({
  render: () => (
    <Combobox items={lists} disabled>
      <ComboboxInput aria-label="List" placeholder="Choose a list" disabled />
      <ListItems />
    </Combobox>
  ),
});

export const Invalid = meta.story({
  render: () => (
    <Field data-invalid>
      <Label htmlFor="combo-list">List</Label>
      <Combobox items={lists}>
        <ComboboxInput id="combo-list" placeholder="Choose a list" aria-invalid />
        <ListItems />
      </Combobox>
      <FieldDescription>Where this file will be saved.</FieldDescription>
      <FieldError>Choose a list for this file.</FieldError>
    </Field>
  ),
});

function MultipleExample() {
  const anchor = useComboboxAnchor();
  return (
    <Combobox items={labels} multiple defaultValue={["urgent", "design"]} onValueChange={fn()}>
      <ComboboxChips ref={anchor}>
        <ComboboxValue>
          {(selected: string[]) => (
            <>
              {selected.map((item) => (
                <ComboboxChip key={item}>{item}</ComboboxChip>
              ))}
              <ComboboxChipsInput aria-label="Labels" placeholder={selected.length ? "" : "Add labels"} />
            </>
          )}
        </ComboboxValue>
      </ComboboxChips>
      <ComboboxContent anchor={anchor}>
        <ComboboxEmpty>No labels found.</ComboboxEmpty>
        <ComboboxList>
          {(item: string) => (
            <ComboboxItem key={item} value={item}>
              {item}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}

export const Multiple = meta.story({ render: () => <MultipleExample /> });

export const Open = meta.story({
  render: () => (
    <Combobox items={lists} defaultOpen>
      <ComboboxInput aria-label="List" placeholder="Choose a list" />
      <ListItems />
    </Combobox>
  ),
});
