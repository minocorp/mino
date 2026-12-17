import { useEffect, useState } from "react";

import type { FileMatch, FilesRoot } from "@mino/client";

import { useWorkspace } from "../use-workspace";

const TYPING_MS = 80;

export function useFileMatches(host: string, root: FilesRoot | null, query: string): readonly FileMatch[] {
  const { hosts } = useWorkspace();
  const [matches, setMatches] = useState<readonly FileMatch[]>([]);
  const kind = root?.kind;
  const id = root?.id;

  useEffect(() => {
    if (kind === undefined || id === undefined) {
      setMatches([]);
      return;
    }
    let isCurrent = true;
    const search = () =>
      hosts
        .link(host)
        .searchFiles({ kind, id }, query)
        .then((found) => isCurrent && setMatches(found))
        .catch(() => undefined);
    const timer = setTimeout(search, TYPING_MS);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [hosts, host, kind, id, query]);

  return matches;
}
