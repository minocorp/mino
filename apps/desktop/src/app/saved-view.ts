import type { View } from "./view";

const VIEW_KEY = "mino-view";

export function savedView(): View {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(VIEW_KEY) ?? "null");
    return isView(saved) ? saved : { kind: "new" };
  } catch {
    return { kind: "new" };
  }
}

export function saveView(view: View): void {
  localStorage.setItem(VIEW_KEY, JSON.stringify(view));
}

function isView(value: unknown): value is View {
  if (typeof value !== "object" || value === null || !("kind" in value)) {
    return false;
  }
  if (value.kind === "new" || value.kind === "settings") {
    return true;
  }
  if (value.kind !== "session" || !("session" in value)) {
    return false;
  }
  const { session } = value;
  return (
    typeof session === "object" &&
    session !== null &&
    "host" in session &&
    "id" in session &&
    typeof session.host === "string" &&
    typeof session.id === "string"
  );
}
