import { FileTextIcon, PencilIcon, SearchIcon } from "lucide-react";
import { expect, fn, waitFor } from "storybook/test";

import preview from "../../.storybook/preview";
import { useHighlightedCode } from "../hooks/use-highlighted-code";
import {
  Attachment,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
} from "./attachment";
import { Avatar, AvatarFallback } from "./avatar";
import { Bubble, BubbleContent } from "./bubble";
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
} from "./code-block";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./collapsible";
import { Marker, MarkerContent } from "./marker";
import {
  Message,
  MessageAvatar,
  MessageContent,
  MessageFooter,
  MessageHeader,
} from "./message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "./message-scroller";
import {
  Questionnaire,
  QuestionnaireActions,
  QuestionnaireChoice,
  QuestionnaireChoiceDescription,
  QuestionnaireChoices,
  QuestionnaireItem,
  QuestionnaireSubmit,
  QuestionnaireTitle,
} from "./questionnaire";
import { Spinner } from "./spinner";
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "./trace";

const snippet = `rename-files \\
  --pattern "report-*.md" \\
  --prefix "2026-" \\
  --dry-run
`;

const meta = preview.meta({
  title: "Chat/MessageScroller",
  component: MessageScrollerProvider,
  parameters: { layout: "centered" },
  argTypes: {
    defaultScrollPosition: {
      control: "select",
      options: ["start", "end", "last-anchor"],
    },
    autoScroll: { control: "boolean" },
  },
  args: { defaultScrollPosition: "end", autoScroll: true },
  decorators: [
    (Story) => (
      <div className="h-[560px] w-[640px] rounded-xl border p-4">
        <Story />
      </div>
    ),
  ],
});

function UserMessage({ children }: { children: string }) {
  return (
    <Message align="end">
      <MessageContent>
        <Bubble>
          <BubbleContent>{children}</BubbleContent>
        </Bubble>
      </MessageContent>
    </Message>
  );
}

function AssistantAvatar() {
  return (
    <MessageAvatar>
      <Avatar size="sm">
        <AvatarFallback>M</AvatarFallback>
      </Avatar>
    </MessageAvatar>
  );
}

function AssistantMessage({
  children,
  time,
}: {
  children: React.ReactNode;
  time?: string;
}) {
  return (
    <Message>
      <AssistantAvatar />
      <MessageContent>
        <MessageHeader>Assistant</MessageHeader>
        {children}
        {time ? <MessageFooter>{time}</MessageFooter> : null}
      </MessageContent>
    </Message>
  );
}

function HighlightedSnippet({ code }: { code: string }) {
  const lines = useHighlightedCode(code, "bash");

  return (
    <>
      {lines.map((line, index) => (
        <CodeBlockLine key={index}>{line}</CodeBlockLine>
      ))}
    </>
  );
}

function ScrollerShell({
  children,
  ...props
}: React.ComponentProps<typeof MessageScrollerProvider>) {
  return (
    <MessageScrollerProvider {...props}>
      <MessageScroller>
        <MessageScrollerViewport aria-label="Conversation with assistant">
          <MessageScrollerContent>{children}</MessageScrollerContent>
        </MessageScrollerViewport>
        <MessageScrollerButton />
      </MessageScroller>
    </MessageScrollerProvider>
  );
}

export const Default = meta.story({
  render: (args) => (
    <ScrollerShell {...args}>
      {Array.from({ length: 12 }, (_, index) => (
        <MessageScrollerItem key={index} messageId={`m${index}`}>
          {index % 2 === 0 ? (
            <UserMessage>{`Question number ${index / 2 + 1} about my document.`}</UserMessage>
          ) : (
            <AssistantMessage>
              <Bubble variant="muted">
                <BubbleContent>{`Answer number ${(index + 1) / 2} from the assistant.`}</BubbleContent>
              </Bubble>
            </AssistantMessage>
          )}
        </MessageScrollerItem>
      ))}
    </ScrollerShell>
  ),
});

export const Conversation = meta.story({
  render: (args) => (
    <ScrollerShell {...args}>
      <MessageScrollerItem messageId="day">
        <Marker variant="separator">
          <MarkerContent>Tuesday, December 15</MarkerContent>
        </Marker>
      </MessageScrollerItem>
      <MessageScrollerItem messageId="u1">
        <Message align="end">
          <MessageContent>
            <Attachment size="sm">
              <AttachmentMedia>
                <FileTextIcon />
              </AttachmentMedia>
              <AttachmentContent>
                <AttachmentTitle>meeting-notes.pdf</AttachmentTitle>
                <AttachmentDescription>PDF, 88 KB</AttachmentDescription>
              </AttachmentContent>
            </Attachment>
            <Bubble>
              <BubbleContent>
                Summarize this document and rename the files in the folder to
                match.
              </BubbleContent>
            </Bubble>
          </MessageContent>
        </Message>
      </MessageScrollerItem>
      <MessageScrollerItem messageId="a1">
        <AssistantMessage time="9:41 AM">
          <Trace>
            <TraceCollapsible>
              <TraceCollapsibleTrigger>
                <TraceLine>
                  <TraceIcon>
                    <SearchIcon />
                  </TraceIcon>
                  <TraceTitle>Read file</TraceTitle>
                  <TraceDescription>meeting-notes.pdf</TraceDescription>
                </TraceLine>
              </TraceCollapsibleTrigger>
              <TraceCollapsibleContent>
                Read 12 pages and extracted the main sections.
              </TraceCollapsibleContent>
            </TraceCollapsible>
            <TraceLine>
              <TraceIcon>
                <PencilIcon />
              </TraceIcon>
              <TraceTitle>Wrote summary</TraceTitle>
              <TraceDescription>summary.md</TraceDescription>
            </TraceLine>
          </Trace>
          <Bubble variant="ghost">
            <BubbleContent>
              The document covers three decisions and two open questions. I
              wrote a summary. Here is the rename command I can run for you.
            </BubbleContent>
          </Bubble>
          <CodeBlock size="sm">
            <CodeBlockHeader>
              <CodeBlockTitle>shell</CodeBlockTitle>
              <CodeBlockActions>
                <CodeBlockCopyButton value={snippet} />
              </CodeBlockActions>
            </CodeBlockHeader>
            <CodeBlockContent>
              <HighlightedSnippet code={snippet} />
            </CodeBlockContent>
          </CodeBlock>
        </AssistantMessage>
      </MessageScrollerItem>
      <MessageScrollerItem messageId="a2">
        <AssistantMessage>
          <Bubble variant="muted">
            <BubbleContent>Which naming style should I use?</BubbleContent>
          </Bubble>
          <Questionnaire onSubmit={fn()}>
            <QuestionnaireItem name="time" required>
              <QuestionnaireTitle>Pick a naming style</QuestionnaireTitle>
              <QuestionnaireChoices>
                <QuestionnaireChoice value="morning">
                  Date prefix
                  <QuestionnaireChoiceDescription>
                    Example: 2026-12-15-notes.md
                  </QuestionnaireChoiceDescription>
                </QuestionnaireChoice>
                <QuestionnaireChoice value="afternoon">
                  Sequential number
                  <QuestionnaireChoiceDescription>
                    Example: 001-notes.md
                  </QuestionnaireChoiceDescription>
                </QuestionnaireChoice>
                <QuestionnaireChoice value="thursday">
                  Keep original names
                </QuestionnaireChoice>
              </QuestionnaireChoices>
            </QuestionnaireItem>
            <QuestionnaireActions>
              <QuestionnaireSubmit>Apply</QuestionnaireSubmit>
            </QuestionnaireActions>
          </Questionnaire>
        </AssistantMessage>
      </MessageScrollerItem>
      <MessageScrollerItem messageId="u2" scrollAnchor>
        <UserMessage>Date prefix please.</UserMessage>
      </MessageScrollerItem>
      <MessageScrollerItem messageId="a3">
        <AssistantMessage time="9:43 AM">
          <Trace>
            <TraceLine>
              <TraceIcon>
                <PencilIcon />
              </TraceIcon>
              <TraceTitle>Renamed files</TraceTitle>
              <TraceDescription>8 files</TraceDescription>
            </TraceLine>
          </Trace>
          <Bubble variant="muted">
            <BubbleContent>
              Done. I renamed 8 files with a date prefix.
            </BubbleContent>
          </Bubble>
        </AssistantMessage>
      </MessageScrollerItem>
    </ScrollerShell>
  ),
});

export const Streaming = meta.story({
  render: (args) => (
    <ScrollerShell {...args}>
      <MessageScrollerItem messageId="u1" scrollAnchor>
        <UserMessage>What is in this folder?</UserMessage>
      </MessageScrollerItem>
      <MessageScrollerItem messageId="a1">
        <AssistantMessage>
          <Trace>
            <TraceLine>
              <TraceIcon>
                <SearchIcon />
              </TraceIcon>
              <TraceTitle>Listed files</TraceTitle>
              <TraceDescription>8 results</TraceDescription>
            </TraceLine>
            <TraceLine status="running">
              <TraceIcon>
                <Spinner />
              </TraceIcon>
              <TraceTitle>Reading file</TraceTitle>
            </TraceLine>
            <TraceLine status="pending">
              <TraceIcon>
                <PencilIcon />
              </TraceIcon>
              <TraceTitle>Summarizing</TraceTitle>
            </TraceLine>
          </Trace>
          <Bubble variant="ghost">
            <BubbleContent>The folder contains 8 files and</BubbleContent>
          </Bubble>
        </AssistantMessage>
      </MessageScrollerItem>
    </ScrollerShell>
  ),
});

export const OpeningAFold = meta.story({
  render: (args) => (
    <ScrollerShell {...args}>
      {Array.from({ length: 10 }, (_, index) => (
        <MessageScrollerItem key={index} messageId={`m${index}`}>
          <UserMessage>{`Question number ${index + 1} about my document.`}</UserMessage>
        </MessageScrollerItem>
      ))}
      <MessageScrollerItem messageId="steps">
        <Collapsible>
          <CollapsibleTrigger>Worked for 2m 14s</CollapsibleTrigger>
          <CollapsibleContent>
            {Array.from({ length: 30 }, (_, index) => (
              <p key={index}>{`Step ${index + 1}`}</p>
            ))}
          </CollapsibleContent>
        </Collapsible>
      </MessageScrollerItem>
    </ScrollerShell>
  ),
  play: async ({ canvas, userEvent }) => {
    const trigger = canvas.getByRole("button", { name: "Worked for 2m 14s" });
    const viewport = canvas.getByRole("region", { name: "Conversation with assistant" });
    const viewportEnd = viewport.getBoundingClientRect().bottom;
    await waitFor(() => expect(trigger.getBoundingClientRect().bottom).toBeCloseTo(viewportEnd, -1));
    const top = trigger.getBoundingClientRect().top;

    await userEvent.click(trigger);
    await waitFor(() => expect(canvas.getByRole("button", { name: "Scroll to end" })).toHaveAttribute("data-active", "true"));

    await expect(trigger.getBoundingClientRect().top).toBeCloseTo(top, -1);
  },
});

export const PinnedToStart = meta.story({
  args: { defaultScrollPosition: "start" },
  render: (args) => (
    <ScrollerShell {...args}>
      {Array.from({ length: 10 }, (_, index) => (
        <MessageScrollerItem key={index} messageId={`m${index}`}>
          <AssistantMessage>
            <Bubble variant="muted">
              <BubbleContent>{`Note ${index + 1}: this is a placeholder message.`}</BubbleContent>
            </Bubble>
          </AssistantMessage>
        </MessageScrollerItem>
      ))}
    </ScrollerShell>
  ),
});
