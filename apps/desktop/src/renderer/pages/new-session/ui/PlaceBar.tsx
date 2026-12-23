import { Folder, Laptop, Plus, Server } from "lucide-react";
import { type ReactNode, useMemo } from "react";
import { isHostOffline } from "@mino/client";
import type { Checkout } from "@mino/proto";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@mino/ui/components/dropdown-menu";
import { runCommand } from "@/shared/model/commands";
import { minoStore, useMino } from "@/shared/model/store";
import { type ChosenPlace, listHostChoices, listProjectChoices } from "../model/places";
import { CheckoutPicker } from "./CheckoutPicker";
import { PlaceTrigger } from "./PlaceTrigger";

export function PlaceBar({
  place,
  checkout,
  onChooseCheckout,
}: {
  place: ChosenPlace;
  checkout: Checkout;
  onChooseCheckout: (checkout: Checkout) => void;
}) {
  const hasSeveralHosts = useMino((s) => s.hosts.length > 1);
  const { host, project } = place;

  return (
    <div className="flex items-center gap-0.5 px-2">
      <ProjectMenu place={place} />
      {hasSeveralHosts && <HostMenu place={place} />}
      {project?.branch && (
        <CheckoutPicker
          host={host}
          projectId={project.id}
          currentBranch={project.branch}
          checkout={checkout}
          onChoose={onChooseCheckout}
        />
      )}
    </div>
  );
}

function ProjectMenu({ place }: { place: ChosenPlace }) {
  const hosts = useMino((s) => s.hosts);
  const choices = useMemo(() => listProjectChoices(hosts, place), [hosts, place]);
  const { setPlace } = minoStore.getState();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<PlaceTrigger icon={<Folder />} label={place.project?.name ?? "No project"} isProminent />}
      />
      <DropdownMenuContent className="w-57">
        <DropdownMenuRadioGroup
          value={place.project ? `${place.host.id}/${place.project.id}` : null}
          className="max-h-65 overflow-y-auto"
        >
          {choices.map(({ id, name, note, isOffline, place: next }) => (
            <DropdownMenuRadioItem key={id} value={id} closeOnClick disabled={isOffline} onClick={() => setPlace(next)}>
              <span className="truncate">{name}</span>
              <Note>{isOffline ? "Offline" : note}</Note>
            </DropdownMenuRadioItem>
          ))}
          <DropdownMenuRadioItem
            value={null}
            closeOnClick
            onClick={() => setPlace({ host: place.host.id, project: null })}
          >
            No project
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => runCommand("add-project")}>
          <Plus />
          Add Project…
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function HostMenu({ place }: { place: ChosenPlace }) {
  const hosts = useMino((s) => s.hosts);
  const choices = useMemo(() => listHostChoices(hosts, place), [hosts, place]);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<PlaceTrigger icon={place.host.isLocal ? <Laptop /> : <Server />} label={place.host.name} />}
      />
      <DropdownMenuContent className="w-50">
        <DropdownMenuRadioGroup value={place.host.id}>
          {choices.map(({ host, place: next }) => {
            const isOffline = isHostOffline(host.state);
            return (
              <DropdownMenuRadioItem
                key={host.id}
                value={host.id}
                closeOnClick
                disabled={isOffline}
                onClick={() => minoStore.getState().setPlace(next)}
              >
                {host.name}
                {isOffline && <Note>Offline</Note>}
              </DropdownMenuRadioItem>
            );
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Note({ children }: { children: ReactNode }) {
  return children && <span className="min-w-0 truncate text-xs text-muted-foreground">{children}</span>;
}
