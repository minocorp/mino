import { CopyButton } from "@/components/CopyButton";
import { ContextMenu, MenuItem } from "@/components/ui/menu";
import { copyText } from "@/lib/clipboard";
import { HoverActions } from "./HoverActions";
import { Markdown } from "./Markdown";

export function Reply({ text, fullText }: { text: string; fullText?: string }) {
  if (!fullText) return <Markdown text={text} />;
  return (
    <ContextMenu items={<MenuItem title="Copy Reply" onClick={() => copyText(fullText)} />}>
      <div className="group/actions relative">
        <Markdown text={text} />
        <HoverActions align="start">
          <CopyButton text={fullText} />
        </HoverActions>
      </div>
    </ContextMenu>
  );
}
