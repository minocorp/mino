import { useEffect, useState } from "react";

import { useWorkspace } from "../use-workspace";

export function useBranches(host: string, project: string): readonly string[] {
  const { hosts } = useWorkspace();
  const [branches, setBranches] = useState<readonly string[]>([]);

  useEffect(() => {
    let isCurrent = true;
    hosts
      .link(host)
      .branches(project)
      .then((listed) => isCurrent && setBranches(listed))
      .catch(() => undefined);
    return () => {
      isCurrent = false;
    };
  }, [hosts, host, project]);

  return branches;
}
