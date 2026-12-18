import { useEffect, useState } from "react";

import { LOCAL_HOST, type Hosts, type Topic } from "@mino/client";

export function useLocalValue<T>(hosts: Hosts, topic: Topic & string): T | null {
  const [value, setValue] = useState<T | null>(null);

  useEffect(() => {
    const link = hosts.link(LOCAL_HOST);
    const stopValue = link.subscribe<T>(topic, setValue);
    const stopState = link.onState((state) => {
      if (state === "offline") {
        setValue(null);
      }
    });
    return () => {
      stopValue();
      stopState();
    };
  }, [hosts, topic]);

  return value;
}
