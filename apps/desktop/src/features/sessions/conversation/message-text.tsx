import { FileIcon } from "lucide-react";

import { splitPath } from "../format";

const MENTION = /((?<=^|\s)@(?=\S*[./])[^\s@]*[\w/-])/;

type MessageTextProps = {
  text: string;
};

export function MessageText({ text }: MessageTextProps) {
  return (
    <p className="break-keep wrap-anywhere whitespace-pre-wrap">
      {text.split(MENTION).map((part, index) =>
        part.startsWith("@") && MENTION.test(part) ? (
          <span key={index} title={part.slice(1)} className="inline-flex items-center gap-1 align-bottom font-medium">
            <FileIcon className="size-3.5 text-primary" />
            {splitPath(part.slice(1)).name}
          </span>
        ) : (
          part
        ),
      )}
    </p>
  );
}
