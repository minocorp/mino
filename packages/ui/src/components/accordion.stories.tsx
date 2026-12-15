import preview from "../../.storybook/preview";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "./accordion";

const meta = preview.meta({
  title: "Layout/Accordion",
  component: Accordion,
  decorators: [
    (Story) => (
      <div className="w-96">
        <Story />
      </div>
    ),
  ],
});

export const Default = meta.story({
  render: (args) => (
    <Accordion {...args} defaultValue={["account"]}>
      <AccordionItem value="account">
        <AccordionTrigger>How do I update my account?</AccordionTrigger>
        <AccordionContent>
          Open your profile settings to change your name, email address, and password.
        </AccordionContent>
      </AccordionItem>
      <AccordionItem value="notifications">
        <AccordionTrigger>How do notifications work?</AccordionTrigger>
        <AccordionContent>
          Choose which events notify you and how often you want to hear about them.
        </AccordionContent>
      </AccordionItem>
      <AccordionItem value="privacy">
        <AccordionTrigger>Where is my data stored?</AccordionTrigger>
        <AccordionContent>
          Everything stays on your device unless you choose to sync it.
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  ),
});

export const Multiple = meta.story({
  render: (args) => (
    <Accordion {...args} multiple defaultValue={["documents", "projects"]}>
      <AccordionItem value="documents">
        <AccordionTrigger>Documents</AccordionTrigger>
        <AccordionContent>
          Files you have created or that were shared with you.
        </AccordionContent>
      </AccordionItem>
      <AccordionItem value="projects">
        <AccordionTrigger>Projects</AccordionTrigger>
        <AccordionContent>
          Collections of documents grouped by team or topic.
        </AccordionContent>
      </AccordionItem>
      <AccordionItem value="settings">
        <AccordionTrigger>Settings</AccordionTrigger>
        <AccordionContent>
          Preferences for your account and workspace.
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  ),
});

export const Disabled = meta.story({
  render: (args) => (
    <Accordion {...args}>
      <AccordionItem value="available">
        <AccordionTrigger>Daily summary</AccordionTrigger>
        <AccordionContent>
          Receive a short briefing every morning at 8:00.
        </AccordionContent>
      </AccordionItem>
      <AccordionItem value="locked" disabled>
        <AccordionTrigger>Weekly review (coming soon)</AccordionTrigger>
        <AccordionContent>Not available yet.</AccordionContent>
      </AccordionItem>
    </Accordion>
  ),
});
