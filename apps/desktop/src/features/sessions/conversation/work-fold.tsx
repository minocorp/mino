import { Markdown } from "@mino/ui/components/markdown";

import type { SessionRef } from "../workspace";

import { Disclosure } from "./disclosure";
import type { WorkBlock } from "./outline";
import { StepList } from "./step-list";
import { StepSummary } from "./step-summary";

type WorkFoldProps = {
  session: SessionRef;
  label: string;
  blocks: readonly WorkBlock[];
};

export function WorkFold({ session, label, blocks }: WorkFoldProps) {
  const Steps = blocks.length === 1 ? StepList : StepSummary;

  return (
    <Disclosure label={<span className="text-muted-foreground">{label}</span>}>
      <div className="mt-2.5 ml-1.5 flex flex-col gap-3 border-l border-input py-0.5 pl-3.5">
        {blocks.map((block) =>
          block.kind === "text" ? (
            <Markdown key={block.id} className="select-text">
              {block.text}
            </Markdown>
          ) : (
            <Steps key={block.id} session={session} steps={block.steps} />
          ),
        )}
      </div>
    </Disclosure>
  );
}
