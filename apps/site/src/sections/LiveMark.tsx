import { useSignalEffect } from "@preact/signals";

import { Mark } from "@/components/Mark";
import { tone } from "@/demo/daemon";
import type { Tone } from "@/demo/model";

const FAVICONS: Record<Tone, string> = {
  question: "/favicon-question.svg",
  unread: "/favicon-unread.svg",
  working: "/favicon.svg",
  calm: "/favicon.svg",
};

export function LiveMark() {
  return <Mark tone={tone.value} />;
}

export function HeaderMark() {
  useSignalEffect(() => {
    document.querySelector('link[rel="icon"]')?.setAttribute("href", FAVICONS[tone.value]);
  });
  return <LiveMark />;
}
