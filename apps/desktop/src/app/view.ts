import type { SessionRef } from "../features/sessions";

export type View = { kind: "new" } | { kind: "session"; session: SessionRef } | { kind: "settings" };
