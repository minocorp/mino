import preview from "../../.storybook/preview";
import { Avatar, AvatarFallback } from "./avatar";
import { Bubble, BubbleContent } from "./bubble";
import {
  Message,
  MessageAvatar,
  MessageContent,
  MessageFooter,
  MessageGroup,
  MessageHeader,
} from "./message";

const meta = preview.meta({
  title: "Chat/Message",
  component: Message,
  argTypes: { align: { control: "select", options: ["start", "end"] } },
  args: { align: "start" },
});

export const Default = meta.story({
  render: (args) => (
    <Message {...args}>
      <MessageContent>
        <Bubble variant="muted">
          <BubbleContent>Here is a short summary of the document.</BubbleContent>
        </Bubble>
      </MessageContent>
    </Message>
  ),
});

export const Alignment = meta.story({
  render: (args) => (
    <MessageGroup>
      <Message {...args} align="start">
        <MessageContent>
          <Bubble variant="muted">
            <BubbleContent>What should I do first?</BubbleContent>
          </Bubble>
        </MessageContent>
      </Message>
      <Message {...args} align="end">
        <MessageContent>
          <Bubble>
            <BubbleContent>Start with the introduction.</BubbleContent>
          </Bubble>
        </MessageContent>
      </Message>
    </MessageGroup>
  ),
});

export const WithAvatarHeaderFooter = meta.story({
  render: (args) => (
    <MessageGroup>
      <Message {...args} align="start">
        <MessageAvatar>
          <Avatar size="sm">
            <AvatarFallback>A</AvatarFallback>
          </Avatar>
        </MessageAvatar>
        <MessageContent>
          <MessageHeader>Assistant</MessageHeader>
          <Bubble variant="muted">
            <BubbleContent>
              I renamed the three files and saved the changes.
            </BubbleContent>
          </Bubble>
          <MessageFooter>9:41 AM</MessageFooter>
        </MessageContent>
      </Message>
      <Message {...args} align="end">
        <MessageAvatar>
          <Avatar size="sm">
            <AvatarFallback>Y</AvatarFallback>
          </Avatar>
        </MessageAvatar>
        <MessageContent>
          <MessageHeader>You</MessageHeader>
          <Bubble>
            <BubbleContent>Thanks, that works.</BubbleContent>
          </Bubble>
          <MessageFooter>9:42 AM</MessageFooter>
        </MessageContent>
      </Message>
    </MessageGroup>
  ),
});

export const GhostAssistant = meta.story({
  render: (args) => (
    <Message {...args}>
      <MessageContent>
        <MessageHeader>Assistant</MessageHeader>
        <Bubble variant="ghost">
          <BubbleContent>
            The document has three sections: an overview, a list of changes,
            and next steps.
          </BubbleContent>
        </Bubble>
        <MessageFooter>9:45 AM</MessageFooter>
      </MessageContent>
    </Message>
  ),
});
