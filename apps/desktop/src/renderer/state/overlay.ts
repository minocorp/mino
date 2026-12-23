import { create } from "zustand";
import type { InboxItem } from "@mino/client";
import type { UndoPreview } from "@mino/proto";

export type SettingsTab = "computer" | "appearance" | "shortcuts";

export interface UndoRequest {
  session: { host: string; id: string };
  turn: number;
  preview: UndoPreview;
}

type Overlay =
  | { kind: "search" }
  | { kind: "settings"; tab: SettingsTab }
  | { kind: "addProject" }
  | { kind: "deleteSession"; item: InboxItem }
  | { kind: "undoTurn"; request: UndoRequest };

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
