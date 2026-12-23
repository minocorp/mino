import { type MouseEvent, useEffect, useState } from "react";

import { openFileReference } from "@/actions/files";
import { cn } from "@/lib/cn";
import { useCanViewFiles } from "@/state/activeItem";
import { renderMarkdownInWorker } from "@/worker/client";
import type { RenderedMdBlock } from "@/worker/types";
import { CodeBlock } from "./CodeBlock";
import { MermaidDiagram } from "./MermaidDiagram";

function openClickedFile(event: MouseEvent<HTMLElement>): void {
  const target = event.target as Element;
  const reference = (target.closest("a") ?? target.closest("code"))?.dataset.file;
  if (!reference) return;
  event.preventDefault();
  if (window.getSelection()?.isCollapsed !== false) void openFileReference(reference);
}

export function Markdown({ text }: { text: string }) {
  const canViewFiles = useCanViewFiles();
  const [blocks, setBlocks] = useState<RenderedMdBlock[] | null>(null);

  useEffect(() => {
    let isStale = false;
    renderMarkdownInWorker(text)
      .then((rendered) => !isStale && setBlocks(rendered))
      .catch(() => !isStale && setBlocks(null));
    return () => {
      isStale = true;
    };
  }, [text]);

  if (!blocks) return <div className="mino-prose whitespace-pre-wrap">{text}</div>;

  return (
    <div
      onClick={openClickedFile}
      className={cn("mino-prose flex flex-col gap-3", canViewFiles && "mino-file-links")}
    >
      {blocks.map((block, index) => (
        <Block key={`${block.key}-${index}`} block={block} />
      ))}
    </div>
  );
}

function Block({ block }: { block: RenderedMdBlock }) {
  switch (block.kind) {
    case "code":
      return <CodeBlock lang={block.lang} raw={block.raw} html={block.html} />;
    case "mermaid":
      return <MermaidDiagram code={block.code} />;
    case "math":
      return <div className="overflow-x-auto py-1" dangerouslySetInnerHTML={{ __html: block.html }} />;
    case "html":
      return <div className="min-w-0" dangerouslySetInnerHTML={{ __html: block.html }} />;
  }
}
