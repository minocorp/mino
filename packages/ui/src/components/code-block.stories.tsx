import { FileCodeIcon } from "lucide-react";

import preview from "../../.storybook/preview";
import { useHighlightedCode } from "../hooks/use-highlighted-code";
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockFooter,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
} from "./code-block";

const sample = `type Event = {
  id: string;
  title: string;
  startsAt: string;
};

export function createEvent(title: string, startsAt: Date): Event {
  return {
    id: crypto.randomUUID(),
    title,
    startsAt: startsAt.toISOString(),
  };
}
`;

const meta = preview.meta({
  title: "Chat/CodeBlock",
  component: CodeBlock,
  argTypes: {
    variant: { control: "select", options: ["default", "destructive"] },
    size: { control: "select", options: ["default", "sm"] },
  },
  args: { variant: "default", size: "default" },
});

function Highlighted({ code, language }: { code: string; language: string }) {
  const lines = useHighlightedCode(code, language);

  return (
    <>
      {lines.map((line, index) => (
        <CodeBlockLine key={index}>{line}</CodeBlockLine>
      ))}
    </>
  );
}

export const Default = meta.story({
  render: (args) => (
    <CodeBlock {...args}>
      <CodeBlockContent>{sample}</CodeBlockContent>
      <CodeBlockActions>
        <CodeBlockCopyButton value={sample} />
      </CodeBlockActions>
    </CodeBlock>
  ),
});

export const WithHeader = meta.story({
  render: (args) => (
    <CodeBlock {...args}>
      <CodeBlockHeader>
        <CodeBlockTitle>
          <FileCodeIcon />
          event.ts
        </CodeBlockTitle>
        <CodeBlockActions>
          <CodeBlockCopyButton value={sample} />
        </CodeBlockActions>
      </CodeBlockHeader>
      <CodeBlockContent>{sample}</CodeBlockContent>
    </CodeBlock>
  ),
});

export const Highlight = meta.story({
  render: (args) => (
    <CodeBlock {...args}>
      <CodeBlockHeader>
        <CodeBlockTitle>
          <FileCodeIcon />
          event.ts
        </CodeBlockTitle>
        <CodeBlockActions>
          <CodeBlockCopyButton value={sample} />
        </CodeBlockActions>
      </CodeBlockHeader>
      <CodeBlockContent lineNumbers>
        <Highlighted code={sample} language="typescript" />
      </CodeBlockContent>
    </CodeBlock>
  ),
});

export const LineNumbers = meta.story({
  render: (args) => (
    <CodeBlock {...args}>
      <CodeBlockContent lineNumbers startLine={10}>
        {sample}
      </CodeBlockContent>
    </CodeBlock>
  ),
});

export const LineVariants = meta.story({
  render: (args) => (
    <CodeBlock {...args}>
      <CodeBlockHeader>
        <CodeBlockTitle>diff</CodeBlockTitle>
      </CodeBlockHeader>
      <CodeBlockContent>
        <CodeBlockLine>const startsAt = nextMonday();</CodeBlockLine>
        <CodeBlockLine variant="removed">const hour = 9;</CodeBlockLine>
        <CodeBlockLine variant="added">const hour = 8;</CodeBlockLine>
        <CodeBlockLine variant="highlighted">
          scheduleEvent(title, startsAt, hour);
        </CodeBlockLine>
      </CodeBlockContent>
    </CodeBlock>
  ),
});

export const Wrapped = meta.story({
  render: (args) => (
    <div className="w-72">
      <CodeBlock {...args}>
        <CodeBlockContent wrap>
          {
            "npm run build -- --mode production --outDir dist/release --sourcemap --minify --clean"
          }
        </CodeBlockContent>
      </CodeBlock>
    </div>
  ),
});

export const Small = meta.story({
  args: { size: "sm" },
  render: (args) => (
    <CodeBlock {...args}>
      <CodeBlockHeader>
        <CodeBlockTitle>shell</CodeBlockTitle>
        <CodeBlockActions>
          <CodeBlockCopyButton value="npm run build" />
        </CodeBlockActions>
      </CodeBlockHeader>
      <CodeBlockContent>npm run build</CodeBlockContent>
    </CodeBlock>
  ),
});

export const Destructive = meta.story({
  args: { variant: "destructive" },
  render: (args) => (
    <CodeBlock {...args}>
      <CodeBlockHeader>
        <CodeBlockTitle>Error</CodeBlockTitle>
      </CodeBlockHeader>
      <CodeBlockContent>
        {"Error: failed to reach the mail server (timeout after 30s)"}
      </CodeBlockContent>
      <CodeBlockFooter>Retry in a few minutes.</CodeBlockFooter>
    </CodeBlock>
  ),
});

export const WithFooter = meta.story({
  render: (args) => (
    <CodeBlock {...args}>
      <CodeBlockHeader>
        <CodeBlockTitle>event.ts</CodeBlockTitle>
      </CodeBlockHeader>
      <CodeBlockContent>{sample}</CodeBlockContent>
      <CodeBlockFooter>TypeScript, 12 lines</CodeBlockFooter>
    </CodeBlock>
  ),
});

export const Streaming = meta.story({
  render: (args) => (
    <CodeBlock {...args}>
      <CodeBlockContent>
        <Highlighted code={sample.slice(0, 120)} language="typescript" />
      </CodeBlockContent>
    </CodeBlock>
  ),
});
