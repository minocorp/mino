import { FileText } from "lucide-react";

import { isFileReference } from "@/shared/lib/fileReference";
import { fileName } from "@/shared/lib/path";
import { FileLink } from "./FileLink";

const CODE_OR_MENTION = /(`[^`]+`|(?<=^|\s)@(?=\S*[./])[^\s@]*[\w/-])/g;

export function RichText({ text }: { text: string }) {
  return text.split(CODE_OR_MENTION).map((part, index) => {
    if (part.length > 2 && part.startsWith("`") && part.endsWith("`")) {
      return <InlineCode key={index} code={part.slice(1, -1)} />;
    }
    if (index % 2 === 1) return <FileMention key={index} path={part.slice(1)} />;
    return part;
  });
}

function InlineCode({ code }: { code: string }) {
  const text = <code className="mino-inline-code">{code}</code>;
  return isFileReference(code) ? <FileLink reference={code}>{text}</FileLink> : text;
}

function FileMention({ path }: { path: string }) {
  return (
    <FileLink reference={path} className="inline-flex items-center gap-1 align-baseline font-medium">
      <FileText className="size-3.5 shrink-0 text-muted-foreground" />
      {fileName(path)}
    </FileLink>
  );
}
