import { create } from "zustand";
import type { InboxItem } from "@mino/client";

export type SettingsTab = "computer" | "appearance" | "shortcuts";

type Overlay =
  | { kind: "search" }
  | { kind: "settings"; tab: SettingsTab }
  | { kind: "addProject" }
  | { kind: "deleteSession"; item: InboxItem };

export const useOverlay = create<{ overlay: Overlay | null; isMenuOverPanel: boolean }>(() => ({
  overlay: null,
  isMenuOverPanel: false,
}));

export function openOverlay(overlay: Overlay): void {
  useOverlay.setState({ overlay });
}

export function closeOverlay(): void {
  useOverlay.setState({ overlay: null });
}

export function setMenuOverPanel(isMenuOverPanel: boolean): void {
  useOverlay.setState({ isMenuOverPanel });
}

export function toggleSearch(): void {
  useOverlay.setState(({ overlay }) => ({ overlay: overlay?.kind === "search" ? null : { kind: "search" } }));
}
