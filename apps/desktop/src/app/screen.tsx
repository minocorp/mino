import type { ReactNode } from "react";

import { ErrorBoundary } from "@mino/ui/components/error-boundary";

import { NewSessionScreen, SessionScreen, keyOf } from "../features/sessions";
import { SettingsScreen } from "../features/settings";

import { hosts } from "./hosts";
import { ScreenFailure } from "./screen-failure";
import { SidebarToggle } from "./sidebar-toggle";
import { system } from "./system";
import type { View } from "./view";

type ScreenProps = {
  view: View;
  onView: (view: View) => void;
  onAddProject: () => void;
  onShowShortcuts: () => void;
};

export function Screen({ view, onView, onAddProject, onShowShortcuts }: ScreenProps) {
  const leading = <SidebarToggle />;

  return (
    <ErrorBoundary
      key={view.kind === "session" ? keyOf(view.session) : view.kind}
      fallback={(_, retry) => <ScreenFailure leading={leading} onRetry={retry} />}
    >
      {screenOf(view, leading, { onView, onAddProject, onShowShortcuts })}
    </ErrorBoundary>
  );
}

function screenOf(view: View, leading: ReactNode, { onView, onAddProject, onShowShortcuts }: Omit<ScreenProps, "view">) {
  switch (view.kind) {
    case "new":
      return (
        <NewSessionScreen
          leading={leading}
          onStart={(session) => onView({ kind: "session", session })}
          onAddProject={onAddProject}
        />
      );
    case "session":
      return <SessionScreen target={view.session} leading={leading} onDeleted={() => onView({ kind: "new" })} />;
    case "settings":
      return <SettingsScreen hosts={hosts} system={system} leading={leading} onShowShortcuts={onShowShortcuts} />;
  }
}
