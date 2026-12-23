import { create } from "zustand";
import type { Checkout } from "@mino/proto";

import type { ChosenPlace } from "./places";

const CURRENT: Checkout = { kind: "current" };

const useChosen = create<{ place: string; checkout: Checkout }>(() => ({ place: "", checkout: CURRENT }));

export function useCheckout({ host, project }: ChosenPlace): [Checkout, (checkout: Checkout) => void] {
  const place = `${host.id}/${project?.id ?? ""}`;
  const checkout = useChosen((chosen) => (chosen.place === place ? chosen.checkout : CURRENT));
  return [checkout, (next) => useChosen.setState({ place, checkout: next })];
}
