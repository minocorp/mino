import type { Connection } from "@mino/client";
import type { Session } from "@mino/proto";
import { gt, valid } from "semver";

export function isOlderDaemon(daemonVersion: string, appVersion: string): boolean {
  return Boolean(valid(daemonVersion) && valid(appVersion)) && gt(appVersion, daemonVersion);
}

function hasActiveAgent(sessions: Session[]): boolean {
  return sessions.some(
    ({ status, background }) => status === "working" || status === "question" || Boolean(background?.length),
  );
}

export async function isDaemonIdle(connection: Connection, sessions: () => Session[]): Promise<boolean> {
  if (hasActiveAgent(sessions())) return false;
  const open = await Promise.all(sessions().map(({ id }) => connection.call("terminals/list", { session: id })));
  return open.every((terminals) => terminals.length === 0) && !hasActiveAgent(sessions());
}
