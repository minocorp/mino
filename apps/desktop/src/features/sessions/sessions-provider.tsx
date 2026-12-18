import { useState, type ReactNode } from "react";

import type { Hosts } from "@mino/client";

import { WorkspaceContext } from "./use-workspace";
import { Workspace, type System } from "./workspace";

type SessionsProviderProps = {
  hosts: Hosts;
  system: System;
  children: ReactNode;
};

export function SessionsProvider({ hosts, system, children }: SessionsProviderProps) {
  const [workspace] = useState(() => new Workspace(hosts, system));
  return <WorkspaceContext value={workspace}>{children}</WorkspaceContext>;
}
