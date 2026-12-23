import { WrapText } from "lucide-react";
import { useState } from "react";

import { CopyButton } from "@/components/CopyButton";
import { IconButton } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export function CodeBlock({ lang, raw, html }: { lang: string; raw: string; html: string }) {
  const [isWrapped, setIsWrapped] = useState(false);

  return (
    <div className="surface group/code relative overflow-hidden">
      <div className="absolute top-1.5 right-1.5 z-10 flex items-center gap-0.5 rounded-full bg-popover p-0.5 opacity-0 shadow-raised transition-opacity group-hover/code:opacity-100 focus-within:opacity-100">
        {lang !== "text" && <span className="px-2 text-caption font-medium text-muted-foreground">{lang}</span>}
        <IconButton
          label={isWrapped ? "Scroll long lines" : "Wrap long lines"}
          size="sm"
          isActive={isWrapped}
          onClick={() => setIsWrapped(!isWrapped)}
        >
          <WrapText />
        </IconButton>
        <CopyButton text={raw} />
      </div>
      <div className={cn("mino-code-html", isWrapped && "mino-code-wrap")} dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}
