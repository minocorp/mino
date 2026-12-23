import { useEffect, useId, useState } from "react";

import { tokenHex } from "@/shared/lib/theme";
import { useThemeName } from "@/shared/model/theme";

type Drawing = { kind: "drawing" } | { kind: "drawn"; svg: string } | { kind: "failed" };

const MERMAID_TOKENS = {
  background: "card",
  primaryColor: "secondary",
  primaryTextColor: "foreground",
  primaryBorderColor: "subtle-foreground",
  lineColor: "muted-foreground",
  secondaryColor: "muted",
  tertiaryColor: "popover",
};

function mermaidTheme() {
  const colors = Object.entries(MERMAID_TOKENS).map(([variable, token]) => [variable, tokenHex(token)]);
  return { ...Object.fromEntries(colors), fontFamily: "Pretendard, system-ui, sans-serif", fontSize: "13px" };
}

async function drawMermaid(id: string, code: string): Promise<string> {
  const { default: mermaid } = await import("mermaid");
  mermaid.initialize({
    startOnLoad: false,
    theme: "base",
    themeVariables: mermaidTheme(),
    securityLevel: "strict",
  });
  const { svg } = await mermaid.render(id, code);
  return svg;
}

export function MermaidDiagram({ code }: { code: string }) {
  const id = `mermaid-${useId().replace(/\W/g, "")}`;
  const themeName = useThemeName();
  const [drawing, setDrawing] = useState<Drawing>({ kind: "drawing" });

  useEffect(() => {
    let isStale = false;
    drawMermaid(id, code)
      .then((svg) => !isStale && setDrawing({ kind: "drawn", svg }))
      .catch(() => !isStale && setDrawing({ kind: "failed" }));
    return () => {
      isStale = true;
    };
  }, [id, code, themeName]);

  if (drawing.kind === "drawn") {
    return (
      <div
        className="surface flex justify-center overflow-x-auto p-3.5"
        dangerouslySetInnerHTML={{ __html: drawing.svg }}
      />
    );
  }
  if (drawing.kind === "failed") {
    return <pre className="surface overflow-x-auto p-3.5! font-mono text-xs/5">{code}</pre>;
  }
  return <div className="surface p-3.5 text-xs text-muted-foreground">Drawing diagram…</div>;
}
