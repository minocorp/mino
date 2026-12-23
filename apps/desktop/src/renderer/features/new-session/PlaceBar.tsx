import { Folder, Laptop, Plus, Server } from "lucide-react";
import { useMemo } from "react";
import { isHostOffline } from "@mino/client";
import type { Checkout } from "@mino/proto";

import { runCommand } from "@/commands/commands";
import { Menu, MenuDivider, MenuItem } from "@/components/ui/menu";
import { minoStore, useMino } from "@/state/store";
import { CheckoutPicker } from "./CheckoutPicker";
import { type ChosenPlace, listHostChoices, listProjectChoices } from "./places";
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
    <Menu
      className="w-57"
      trigger={<PlaceTrigger icon={<Folder />} label={place.project?.name ?? "No project"} isProminent />}
    >
      <div className="flex max-h-65 flex-col overflow-y-auto">
        {choices.map(({ id, name, note, isOffline, isChosen, place: next }) => (
          <MenuItem
            key={id}
            title={name}
            note={isOffline ? "Offline" : note}
            isChecked={isChosen}
            disabled={isOffline}
            onClick={() => setPlace(next)}
          />
        ))}
        <MenuItem
          title="No project"
          isChecked={place.project === null}
          onClick={() => setPlace({ host: place.host.id, project: null })}
        />
      </div>
      <MenuDivider />
      <MenuItem title="Add Project…" icon={<Plus />} onClick={() => runCommand("add-project")} />
    </Menu>
  );
}

function HostMenu({ place }: { place: ChosenPlace }) {
  const hosts = useMino((s) => s.hosts);
  const choices = useMemo(() => listHostChoices(hosts, place), [hosts, place]);

  return (
    <Menu
      className="w-50"
      trigger={<PlaceTrigger icon={place.host.isLocal ? <Laptop /> : <Server />} label={place.host.name} />}
    >
      {choices.map(({ host, place: next }) => {
        const isOffline = isHostOffline(host.state);
        return (
          <MenuItem
            key={host.id}
            title={host.name}
            note={isOffline ? "Offline" : null}
            isChecked={host.id === place.host.id}
            disabled={isOffline}
            onClick={() => minoStore.getState().setPlace(next)}
          />
        );
      })}
    </Menu>
  );
}
