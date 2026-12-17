import { NewSessionScreen, SessionScreen, keyOf } from "../features/sessions";
import { SettingsScreen } from "../features/settings";

import { hosts } from "./hosts";
import { SidebarToggle } from "./sidebar-toggle";
import type { View } from "./view";

type ScreenProps = {
  view: View;
  onView: (view: View) => void;
  onAddProject: () => void;
};

export function Screen({ view, onView, onAddProject }: ScreenProps) {
  const leading = <SidebarToggle />;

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
      return (
        <SessionScreen
          key={keyOf(view.session)}
          target={view.session}
          leading={leading}
          onDeleted={() => onView({ kind: "new" })}
        />
      );
    case "settings":
      return <SettingsScreen hosts={hosts} leading={leading} />;
  }
}
