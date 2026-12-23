import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from "@mino/ui/components/context-menu";
import { DropdownMenuItem } from "@mino/ui/components/dropdown-menu";
import { copyText } from "@/shared/lib/clipboard";
import { CopyButton } from "@/shared/ui/CopyButton";
import { HoverActions } from "./HoverActions";
import { Markdown } from "./Markdown";

export function Reply({ text, fullText }: { text: string; fullText?: string }) {
  if (!fullText) return <Markdown text={text} />;
  return (
    <ContextMenu>
      <ContextMenuTrigger
        render={
          <div className="group/actions relative">
            <Markdown text={text} />
            <HoverActions align="start">
              <CopyButton text={fullText} />
            </HoverActions>
          </div>
        }
      />
      <ContextMenuContent className="w-49">
        <DropdownMenuItem onClick={() => copyText(fullText)}>Copy Reply</DropdownMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
