import type { Checkout, Session } from "@mino/proto";
import { sessionKey } from "@mino/state";

export type ComposerTarget =
  | { kind: "session"; host: string; session: Session }
  | { kind: "new"; host: string; projectId: string | null; checkout: Checkout };

export function composerKeyOf(target: ComposerTarget): string {
  return target.kind === "session" ? sessionKey(target.host, target.session.id) : "new-session";
}

export function attachmentKeyOf(target: ComposerTarget): string {
  return target.kind === "session" ? sessionKey(target.host, target.session.id) : `new-session@${target.host}`;
}

export function projectIdOf(target: ComposerTarget): string | null {
  return target.kind === "session" ? (target.session.project ?? null) : target.projectId;
}
