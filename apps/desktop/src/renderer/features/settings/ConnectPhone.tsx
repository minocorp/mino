import { useEffect, useMemo, useState } from "react";
import { encode } from "uqr";

import { rpc } from "@/client/bridge";
import { phoneLink } from "./phoneLink";

const QUIET_ZONE = 4;

export function ConnectPhone({ address }: { address: string }) {
  const name = useTailnetName();
  return (
    <div className="flex items-center gap-4 py-3 pr-3 pl-3.5">
      <div className="min-w-0 flex-1">
        <div>Connect your phone</div>
        <p className="text-label text-muted-foreground">
          Scan this code in the mino app on your phone, or enter the {name ? "name or address" : "address"} there.
        </p>
        <div className="mt-2 font-mono text-label select-text">
          {name && <div className="truncate">{name}</div>}
          <div className="truncate">{address}</div>
        </div>
      </div>
      <QrCode text={phoneLink(address)} label={`QR code for ${address}`} />
    </div>
  );
}

function QrCode({ text, label }: { text: string; label: string }) {
  const { size, path } = useMemo(() => {
    const { size, data } = encode(text, { border: QUIET_ZONE });
    const path = data
      .flatMap((row, y) => row.map((isDark, x) => (isDark ? `M${x} ${y}h1v1h-1z` : "")))
      .join("");
    return { size, path };
  }, [text]);

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className="size-32 shrink-0 rounded-md bg-white fill-black"
    >
      <path d={path} />
    </svg>
  );
}

function useTailnetName(): string | null {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    let isCurrent = true;
    rpc("local", "hosts/list", null)
      .then((hosts) => {
        if (isCurrent) setName(hosts.find((host) => host.self)?.name ?? null);
      })
      .catch(() => {});
    return () => {
      isCurrent = false;
    };
  }, []);
  return name;
}
