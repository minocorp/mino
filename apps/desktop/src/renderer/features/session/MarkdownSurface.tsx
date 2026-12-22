import { WrapText } from "lucide-react";
import { useEffect, useId, useState } from "react";

import { cn } from "../../lib/utils";
import { CopyButton } from "../../components/ui/brand";
import { IconButton } from "../../components/ui/button";
import { type RenderedMdBlock, renderMarkdownInWorker } from "../../worker/client";

let mermaidInit = false;

export function MarkdownSurface({ text }: { text: string }) {
  const [blocks, setBlocks] = useState<RenderedMdBlock[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    void renderMarkdownInWorker(text).then((res) => {
      if (!cancelled) setBlocks(res);
    });
    return () => {
      cancelled = true;
    };
  }, [text]);

  if (!blocks) {
    return <div className="mino-prose whitespace-pre-wrap">{text}</div>;
  }

  return (
    <div className="mino-prose space-y-3">
      {blocks.map((block, index) => {
        if (block.kind === "code") {
          return <CodeBlock key={`${block.key}-${index}`} lang={block.lang} raw={block.raw} html={block.html} />;
        }
        if (block.kind === "mermaid") {
          return <MermaidBlock key={`${block.key}-${index}`} code={block.code} />;
        }
        if (block.kind === "math") {
          return (
            <div
              key={`${block.key}-${index}`}
              className="overflow-x-auto py-1"
              dangerouslySetInnerHTML={{ __html: block.html }}
            />
          );
        }
        return <div key={`${block.key}-${index}`} dangerouslySetInnerHTML={{ __html: block.html }} />;
      })}
    </div>
  );
}

function CodeBlock({ lang, raw, html }: { lang: string; raw: string; html: string }) {
  const [wrap, setWrap] = useState(false);

  return (
    <div className="group/code relative mino-code-block overflow-hidden">
      <div className="absolute top-2 right-2 z-10 flex items-center gap-1 opacity-0 group-hover/code:opacity-100 transition-opacity duration-100">
        {lang && (
          <span className="mino-mono text-[11px] px-1.5 py-0.5 rounded-sm bg-background/90 text-muted-foreground border border-border">
            {lang}
          </span>
        )}
        <IconButton
          side={26}
          label="Toggle line wrap"
          isActive={wrap}
          onClick={() => setWrap((w) => !w)}
          className="bg-background/90 border border-border"
        >
          <WrapText size={12} />
        </IconButton>
        <CopyButton text={raw} side={26} className="bg-background/90 border border-border" />
      </div>

      <div
        className={cn("mino-code-html mino-scroll", wrap && "mino-code-wrap")}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
}

function MermaidBlock({ code }: { code: string }) {
  const id = useId().replace(/:/g, "");
  const [svg, setSvg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void import("mermaid")
      .then(({ default: mermaid }) => {
        if (!mermaidInit) {
          mermaid.initialize({ startOnLoad: false, theme: "dark", securityLevel: "strict" });
          mermaidInit = true;
        }
        return mermaid.render(`m-${id}`, code);
      })
      .then((res) => {
        if (!cancelled) setSvg(res.svg);
      })
      .catch((e) => {
        if (!cancelled) setErr(String(e));
      });
    return () => {
      cancelled = true;
    };
  }, [code, id]);

  if (err) {
    return (
      <pre className="p-3 rounded-lg mino-code-block text-[12px] leading-[19.5px] mino-mono overflow-x-auto">
        {code}
      </pre>
    );
  }
  if (!svg) {
    return <div className="p-3 text-[12px] text-muted-foreground">Rendering diagram…</div>;
  }
  return (
    <div
      className="p-3 rounded-lg mino-code-block overflow-x-auto flex justify-center"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
