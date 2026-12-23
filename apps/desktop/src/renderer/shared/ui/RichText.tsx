import { FileText } from "lucide-react";

import { fileName } from "@/shared/lib/path";

const CODE_OR_MENTION = /(`[^`]+`|(?<=^|\s)@(?=\S*[./])[^\s@]*[\w/-])/g;

export function RichText({ text }: { text: string }) {
  return text.split(CODE_OR_MENTION).map((part, index) => {
    if (part.length > 2 && part.startsWith("`") && part.endsWith("`")) {
      return (
        <code key={index} className="mino-inline-code">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (index % 2 === 1) return <FileMention key={index} path={part.slice(1)} />;
    return part;
  });
}

function FileMention({ path }: { path: string }) {
  return (
    <span title={path} className="inline-flex items-center gap-1 align-baseline font-medium">
      <FileText className="size-3.5 shrink-0 text-muted-foreground" />
      {fileName(path)}
    </span>
  );
}
