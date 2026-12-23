import type { OutlineRow } from "@mino/client";

import { useMino } from "@/shared/model/store";
import { describeWork } from "../lib/stepText";
import { useTranscript } from "../model/TranscriptContext";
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
        {work.blocks.map((block) =>
          block.kind === "text" ? (
            <Markdown key={block.id} text={block.text} />
          ) : (
            <Steps key={block.id} id={block.id} groups={block.groups} isListed={work.blocks.length === 1} />
          ),
        )}
      </div>
    </Disclosure>
  );
}
