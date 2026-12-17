import { useState, type ReactNode } from "react";

import type { Hosts } from "@mino/client";

import { WorkspaceContext } from "./use-workspace";
import { Workspace } from "./workspace";

type SessionsProviderProps = {
  hosts: Hosts;
  children: ReactNode;
};

export function SessionsProvider({ hosts, children }: SessionsProviderProps) {
  const [workspace] = useState(() => new Workspace(hosts));
  return <WorkspaceContext value={workspace}>{children}</WorkspaceContext>;
}
