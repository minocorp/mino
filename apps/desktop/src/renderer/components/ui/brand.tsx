import { Check, Copy, FileText } from "lucide-react";
import { useEffect, useState } from "react";
import type { Agent } from "@mino/proto";

import { cn, fileFolder, fileName } from "../../lib/utils";
import { IconButton } from "./button";

export function MinoLogo({ size = 28, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 1254 1254" fill="currentColor" className={className} aria-label="Mino">
      <path d="M267.1 639.4C267.1 543.9 347.1 448.8 450.5 448.8C518.5 448.8 550.3 486 567.5 502.7C587.8 485.4 624.4 448.9 689.2 448.9C767.7 448.9 804.4 496.9 822.1 555.4C832 588.5 842.6 646.8 882.6 646.8C893.9 646.8 902 641.1 905.6 639.1C906.5 638.6 917.1 631.5 932.1 631.5C955.7 631.5 980.9 648.3 980.9 682.7C980.9 722.6 936.2 800.7 856.9 800.7C791.7 800.7 746.9 746 732.9 668.5C726.9 635.3 726.6 571 674.6 571C641.4 571 615 602.7 615 643V739.5C615 774.8 590.7 799.9 556.8 799.9C522.8 799.9 498.2 774.9 498.2 740.5V642.3C498.2 602.9 481.7 571 446.6 571C413.8 571 386.8 603.2 386.8 641.8V739.6C386.8 774.1 359.3 799.9 326.7 799.9C294.2 799.9 267.1 775.1 267.1 741.1Z" />
      <circle cx="929.1" cy="541.1" r="55.3" />
    </svg>
  );
}

export function AgentMark({ agent, size = 14 }: { agent: Agent; size?: number }) {
  if (agent === "claude") {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" className="shrink-0" aria-label="Claude">
        <path
          fill="#D97757"
          fillRule="evenodd"
          d="M4.709 15.955l4.72-2.647.08-.23-.08-.128H9.2l-.79-.048-2.698-.073-2.339-.097-2.266-.122-.571-.121L0 11.784l.055-.352.48-.321.686.06 1.52.103 2.278.158 1.652.097 2.449.255h.389l.055-.157-.134-.098-.103-.097-2.358-1.596-2.552-1.688-1.336-.972-.724-.491-.364-.462-.158-1.008.656-.722.881.06.225.061.893.686 1.908 1.476 2.491 1.833.365.304.145-.103.019-.073-.164-.274-1.355-2.446-1.446-2.49-.644-1.032-.17-.619a2.97 2.97 0 01-.104-.729L6.283.134 6.696 0l.996.134.42.364.62 1.414 1.002 2.229 1.555 3.03.456.898.243.832.091.255h.158V9.01l.128-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.584.28.48.685-.067.444-.286 1.851-.559 2.903-.364 1.942h.212l.243-.242.985-1.306 1.652-2.064.73-.82.85-.904.547-.431h1.033l.76 1.129-.34 1.166-1.064 1.347-.881 1.142-1.264 1.7-.79 1.36.073.11.188-.02 2.856-.606 1.543-.28 1.841-.315.833.388.091.395-.328.807-1.969.486-2.309.462-3.439.813-.042.03.049.061 1.549.146.662.036h1.622l3.02.225.79.522.474.638-.079.485-1.215.62-1.64-.389-3.829-.91-1.312-.329h-.182v.11l1.093 1.068 2.006 1.81 2.509 2.33.127.578-.322.455-.34-.049-2.205-1.657-.851-.747-1.926-1.62h-.128v.17l.444.649 2.345 3.521.122 1.08-.17.353-.608.213-.668-.122-1.374-1.925-1.415-2.167-1.143-1.943-.14.08-.674 7.254-.316.37-.729.28-.607-.461-.322-.747.322-1.476.389-1.924.315-1.53.286-1.9.17-.632-.012-.042-.14.018-1.434 1.967-2.18 2.945-1.726 1.845-.414.164-.717-.37.067-.662.401-.589 2.388-3.036 1.44-1.882.93-1.086-.006-.158h-.055L4.132 18.56l-1.13.146-.487-.456.061-.746.231-.243 1.908-1.312-.006.006z"
        />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className="shrink-0" aria-label="Codex">
      <path
        fillRule="evenodd"
        d="M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 00-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 01.476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.332-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303l-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948A4.482 4.482 0 014.21 6.327v5.423c0 .333.143.571.428.738l5.947 3.449-1.95 1.118a.432.432 0 01-.476 0zm-.262 3.9c-2.688 0-4.662-2.021-4.662-4.519 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 005.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0010.205 0a5.947 5.947 0 00-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309a5.96 5.96 0 004.162 1.713z"
      />
    </svg>
  );
}

export function LineCounts({ added, removed, className }: { added: number; removed: number; className?: string }) {
  if (added === 0 && removed === 0) return null;
  return (
    <span className={cn("inline-flex items-center gap-[6px] mino-mono shrink-0", className)}>
      {added > 0 && <span className="text-success">+{added}</span>}
      {removed > 0 && <span className="text-destructive">{"\u2212"}{removed}</span>}
    </span>
  );
}

export function FileNameLabel({ path, className }: { path: string; className?: string }) {
  const name = fileName(path);
  const folder = fileFolder(path);
  return (
    <span title={path} className={cn("flex items-center gap-2 min-w-0 flex-1", className)}>
      <span className="shrink-0 text-foreground">{name}</span>
      {folder && (
        <span
          className="text-muted-foreground truncate min-w-0"
          style={{ direction: "rtl", textAlign: "left" }}
        >
          <bdi>{folder}</bdi>
        </span>
      )}
    </span>
  );
}

export function InlineRichText({ text }: { text: string }) {
  const tokens = text.split(/(`[^`]+`|(?<=^|\s)@(?=\S*[./])[^\s@]*[\w/-])/g);
  return (
    <>
      {tokens.map((part, i) => {
        if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
          return (
            <code
              key={i}
              className="mino-mono text-[12px] leading-[19.5px] px-1 py-0.5 rounded-sm bg-background/60"
            >
              {part.slice(1, -1)}
            </code>
          );
        }
        if (part.startsWith("@") && part.length > 1) {
          const rawPath = part.slice(1);
          return (
            <span
              key={i}
              title={rawPath}
              className="inline-flex items-center gap-1 font-medium text-foreground align-baseline"
            >
              <FileText size={12} className="text-primary inline shrink-0" />
              <span>{fileName(rawPath)}</span>
            </span>
          );
        }
        return <span key={i}>{part}</span>;
      })}
    </>
  );
}

export function CopyButton({
  text,
  side = 26,
  className,
}: {
  text: string;
  side?: number;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);

  return (
    <IconButton
      side={side}
      label={copied ? "Copied" : "Copy"}
      onClick={() => {
        void navigator.clipboard.writeText(text);
        setCopied(true);
      }}
      className={className}
    >
      {copied ? <Check size={12} /> : <Copy size={12} />}
    </IconButton>
  );
}

export function ResizeHandle({
  onResize,
  onResizeEnd,
  onReset,
  invert = false,
  visibleLine = false,
}: {
  onResize: (deltaX: number) => void;
  onResizeEnd?: () => void;
  onReset: () => void;
  invert?: boolean;
  visibleLine?: boolean;
}) {
  const handlePointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    let lastX = e.clientX;
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - lastX;
      lastX = ev.clientX;
      onResize(invert ? -dx : dx);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      onResizeEnd?.();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      onPointerDown={handlePointerDown}
      onDoubleClick={onReset}
      className={cn(
        "relative w-px shrink-0 cursor-col-resize group z-20",
        visibleLine ? "bg-border" : "bg-transparent",
      )}
    >
      <div className="absolute inset-y-0 -left-1 -right-1" />
      <div className="absolute inset-y-0 -left-[1px] w-[3px] bg-primary/55 opacity-0 group-hover:opacity-100 transition-opacity duration-100" />
    </div>
  );
}
