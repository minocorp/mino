import { Hosts, tauriLink } from "@mino/client";

import { version } from "../../package.json";

const CACHE_KEY = "mino-hosts";

export const hosts = new Hosts(
  tauriLink,
  { name: "mino-desktop", version },
  {
    load: () => localStorage.getItem(CACHE_KEY),
    save: (text) => localStorage.setItem(CACHE_KEY, text),
  },
);

import.meta.hot?.dispose(() => hosts.dispose());
