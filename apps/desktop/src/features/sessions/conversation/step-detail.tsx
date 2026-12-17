import { useEffect, useState } from "react";

import { messageOf } from "../format";
import { useWorkspace } from "../use-workspace";
import type { SessionRef } from "../workspace";

import { DetailLines } from "./detail-lines";

type StepDetailProps = {
  session: SessionRef;
  step: number;
};

export function StepDetail({ session: { host, id }, step }: StepDetailProps) {
  const { hosts } = useWorkspace();
  const [detail, setDetail] = useState<string | null>(null);

  useEffect(() => {
    let isCurrent = true;
    hosts
      .link(host)
      .stepDetail(id, step)
      .catch(messageOf)
      .then((text) => isCurrent && setDetail(text));
    return () => {
      isCurrent = false;
    };
  }, [hosts, host, id, step]);

  return detail === null ? null : <DetailLines lines={(detail || "No output").split("\n")} />;
}
