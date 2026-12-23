import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";

import { copyText } from "@/shared/lib/clipboard";
import { IconButton } from "./IconButton";

const CONFIRMATION_MS = 2000;

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [isCopied, setIsCopied] = useState(false);

  useEffect(() => {
    if (!isCopied) return;
    const timer = setTimeout(() => setIsCopied(false), CONFIRMATION_MS);
    return () => clearTimeout(timer);
  }, [isCopied]);

  const copy = () => {
    copyText(text);
    setIsCopied(true);
  };

  return (
    <IconButton size="icon-xs" label={isCopied ? "Copied" : label} onClick={copy}>
      {isCopied ? <Check className="text-success" /> : <Copy />}
    </IconButton>
  );
}
