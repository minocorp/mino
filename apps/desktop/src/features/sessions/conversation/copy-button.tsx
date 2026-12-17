import { useEffect, useState } from "react";
import { CheckIcon, CopyIcon } from "lucide-react";

import { IconButton } from "../icon-button";

const SHOWN_MS = 2000;

type CopyButtonProps = {
  text: string;
};

export function CopyButton({ text }: CopyButtonProps) {
  const [isCopied, setIsCopied] = useState(false);

  useEffect(() => {
    if (!isCopied) {
      return;
    }
    const timer = setTimeout(() => setIsCopied(false), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [isCopied]);

  const copy = () => {
    void navigator.clipboard.writeText(text).then(() => setIsCopied(true));
  };

  return (
    <IconButton label={isCopied ? "Copied" : "Copy"} className="size-6.5" onClick={copy}>
      {isCopied ? <CheckIcon className="size-3.5 animate-in zoom-in-50" /> : <CopyIcon className="size-3.5" />}
    </IconButton>
  );
}
