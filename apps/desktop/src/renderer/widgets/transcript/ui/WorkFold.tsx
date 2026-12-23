import type { OutlineRow, WorkBlock } from "@mino/client";

import { useMino } from "@/shared/model/store";
import { describeWork } from "../lib/stepText";
import { useTranscript } from "../model/TranscriptContext";
import { Agents } from "./Agents";
import { Disclosure } from "./Disclosure";
import { Markdown } from "./Markdown";
import { Steps } from "./Steps";

export function WorkFold({ work }: { work: Extract<OutlineRow, { kind: "work" }> }) {
  const isAlwaysOpen = useMino((s) => s.density !== "summary");
  const { openKeys, toggle } = useTranscript();
  const key = `work-${work.id}`;

  return (
    <Disclosure
      label={describeWork(work.label)}
      isOpen={isAlwaysOpen || openKeys.has(key)}
      onToggle={() => toggle(key)}
    >
      <div className="mt-2.5 flex flex-col gap-3 border-l border-border pl-4">
        {work.blocks.map((block) => (
          <WorkBlockView key={block.id} block={block} isOnly={work.blocks.length === 1} />
        ))}
      </div>
    </Disclosure>
  );
}

function WorkBlockView({ block, isOnly }: { block: WorkBlock; isOnly: boolean }) {
  switch (block.kind) {
    case "text":
      return <Markdown text={block.text} />;
    case "steps":
      return <Steps id={block.id} groups={block.groups} isListed={isOnly} />;
    case "agents":
      return <Agents steps={block.steps} />;
  }
}
