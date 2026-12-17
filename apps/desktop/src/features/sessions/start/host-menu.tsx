import { LaptopIcon, ServerIcon } from "lucide-react";

import type { KnownHost } from "@mino/client";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@mino/ui/components/dropdown-menu";

import type { Place } from "../workspace";

import { PlaceButton } from "./place-button";
import { hostChoices, type ChosenPlace } from "./places";

type HostMenuProps = {
  hosts: readonly KnownHost[];
  chosen: ChosenPlace;
  onChoose: (place: Place) => void;
};

export function HostMenu({ hosts, chosen, onChoose }: HostMenuProps) {
  const choices = hostChoices(hosts, chosen);

  const choose = (id: string) => {
    const choice = choices.find(({ host }) => host.id === id);
    if (choice) {
      onChoose(choice.place);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<PlaceButton icon={chosen.host.isLocal ? LaptopIcon : ServerIcon} label={chosen.host.name} />}
      />
      <DropdownMenuContent className="w-60">
        <DropdownMenuRadioGroup value={chosen.host.id} onValueChange={choose}>
          {choices.map(({ host }) => (
            <DropdownMenuRadioItem key={host.id} value={host.id} disabled={host.isOffline} closeOnClick>
              <span className="truncate">{host.name}</span>
              {host.isOffline && <span className="ml-auto text-xs text-muted-foreground">Offline</span>}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
