import { useMemo } from "react";
import { isHostOffline } from "@mino/client";

import { OfflineNotice } from "@/entities/host";
import { useMino } from "@/shared/model/store";
import { Composer } from "@/widgets/composer";
import { type ChosenPlace, resolvePlace } from "../model/places";
import { useCheckout } from "../model/useCheckout";
import { PlaceBar } from "./PlaceBar";

export function NewSessionScreen() {
  const hosts = useMino((s) => s.hosts);
  const savedPlace = useMino((s) => s.place);
  const place = useMemo(() => resolvePlace(hosts, savedPlace), [hosts, savedPlace]);

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-6 pb-12">
      <div className="w-full max-w-186">
        {place && <PlaceComposer key={`${place.host.id}/${place.project?.id ?? ""}`} place={place} />}
      </div>
    </div>
  );
}

function PlaceComposer({ place }: { place: ChosenPlace }) {
  const [checkout, setCheckout] = useCheckout(place);
  const { host, project } = place;
  if (isHostOffline(host.state)) return <OfflineNotice host={host} />;

  return (
    <div className="flex flex-col gap-3">
      <h1 className="pb-3 text-center text-xl font-semibold">
        {project ? `What should we build in ${project.name}?` : "What should we work on?"}
      </h1>
      <Composer target={{ kind: "new", host: host.id, projectId: project?.id ?? null, checkout }} />
      <PlaceBar place={place} checkout={checkout} onChooseCheckout={setCheckout} />
    </div>
  );
}
