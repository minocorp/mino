import { FolderIcon, PlusIcon } from "lucide-react";

import type { KnownHost } from "@mino/client";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@mino/ui/components/dropdown-menu";

import { NO_PROJECT } from "../list/list";
import type { Place } from "../workspace";

import { PlaceButton } from "./place-button";
import { noProject, projectChoices, type ChosenPlace } from "./places";

type ProjectMenuProps = {
  hosts: readonly KnownHost[];
  chosen: ChosenPlace;
  onChoose: (place: Place) => void;
  onAdd: () => void;
};

export function ProjectMenu({ hosts, chosen, onChoose, onAdd }: ProjectMenuProps) {
  const choices = projectChoices(hosts, chosen);
  const current = choices.find(({ isChosen }) => isChosen)?.key ?? NO_PROJECT;

  const choose = (key: string) =>
    onChoose(choices.find((choice) => choice.key === key)?.place ?? noProject(chosen.host));

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <PlaceButton icon={FolderIcon} label={chosen.project?.name ?? NO_PROJECT} className="text-foreground" />
        }
      />
      <DropdownMenuContent className="w-60">
        <DropdownMenuRadioGroup value={current} onValueChange={choose}>
          {choices.map(({ key, name, note, isOffline }) => (
            <DropdownMenuRadioItem key={key} value={key} disabled={isOffline} closeOnClick>
              <span className="truncate">{name}</span>
              <span className="ml-auto truncate text-xs text-muted-foreground">{isOffline ? "Offline" : note}</span>
            </DropdownMenuRadioItem>
          ))}
          <DropdownMenuRadioItem value={NO_PROJECT} closeOnClick>
            {NO_PROJECT}
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onAdd}>
          <PlusIcon />
          Add project
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
