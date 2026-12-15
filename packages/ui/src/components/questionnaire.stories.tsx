import { fn } from "storybook/test";

import preview from "../../.storybook/preview";
import {
  Questionnaire,
  QuestionnaireActions,
  QuestionnaireChoice,
  QuestionnaireChoiceDescription,
  QuestionnaireChoices,
  QuestionnaireDescription,
  QuestionnaireError,
  QuestionnaireInput,
  QuestionnaireItem,
  QuestionnaireNext,
  QuestionnairePrevious,
  QuestionnaireProgress,
  QuestionnaireSkip,
  QuestionnaireSubmit,
  QuestionnaireTitle,
} from "./questionnaire";

const meta = preview.meta({
  title: "Chat/Questionnaire",
  component: Questionnaire,
  argTypes: {
    shortcuts: { control: "select", options: [undefined, "letters", "numbers"] },
  },
  args: { onSubmit: fn(), onItemChange: fn() },
  decorators: [
    (Story) => (
      <div className="w-96">
        <Story />
      </div>
    ),
  ],
});

export const Single = meta.story({
  render: (args) => (
    <Questionnaire {...args}>
      <QuestionnaireItem name="time" required>
        <QuestionnaireTitle>Which format do you prefer?</QuestionnaireTitle>
        <QuestionnaireChoices>
          <QuestionnaireChoice value="morning">
            Markdown
          </QuestionnaireChoice>
          <QuestionnaireChoice value="afternoon">
            PDF
          </QuestionnaireChoice>
          <QuestionnaireChoice value="monday">Plain text</QuestionnaireChoice>
        </QuestionnaireChoices>
      </QuestionnaireItem>
      <QuestionnaireActions>
        <QuestionnaireSubmit>Export</QuestionnaireSubmit>
      </QuestionnaireActions>
    </Questionnaire>
  ),
});

export const WithDescriptions = meta.story({
  render: (args) => (
    <Questionnaire {...args}>
      <QuestionnaireItem name="time" required>
        <QuestionnaireTitle>Which format do you prefer?</QuestionnaireTitle>
        <QuestionnaireDescription>
          Pick the format that works best for sharing.
        </QuestionnaireDescription>
        <QuestionnaireChoices>
          <QuestionnaireChoice value="morning">
            Markdown
            <QuestionnaireChoiceDescription>
              Best for editing
            </QuestionnaireChoiceDescription>
          </QuestionnaireChoice>
          <QuestionnaireChoice value="afternoon">
            PDF
            <QuestionnaireChoiceDescription>
              Best for printing
            </QuestionnaireChoiceDescription>
          </QuestionnaireChoice>
          <QuestionnaireChoice value="disabled" disabled>
            Rich text
            <QuestionnaireChoiceDescription>
              Not available
            </QuestionnaireChoiceDescription>
          </QuestionnaireChoice>
        </QuestionnaireChoices>
      </QuestionnaireItem>
      <QuestionnaireActions>
        <QuestionnaireSubmit>Export</QuestionnaireSubmit>
      </QuestionnaireActions>
    </Questionnaire>
  ),
});

export const Multiple = meta.story({
  render: (args) => (
    <Questionnaire {...args}>
      <QuestionnaireItem name="channels" multiple>
        <QuestionnaireTitle>How should I notify you?</QuestionnaireTitle>
        <QuestionnaireChoices>
          <QuestionnaireChoice value="desktop">Desktop notification</QuestionnaireChoice>
          <QuestionnaireChoice value="email">Email</QuestionnaireChoice>
          <QuestionnaireChoice value="push">Mobile push</QuestionnaireChoice>
        </QuestionnaireChoices>
      </QuestionnaireItem>
      <QuestionnaireActions>
        <QuestionnaireSubmit>Save</QuestionnaireSubmit>
      </QuestionnaireActions>
    </Questionnaire>
  ),
});

export const Shortcuts = meta.story({
  args: { shortcuts: "numbers" },
  render: (args) => (
    <Questionnaire {...args}>
      <QuestionnaireItem name="time" required>
        <QuestionnaireTitle>Which format do you prefer?</QuestionnaireTitle>
        <QuestionnaireChoices>
          <QuestionnaireChoice value="morning">Markdown</QuestionnaireChoice>
          <QuestionnaireChoice value="afternoon">PDF</QuestionnaireChoice>
          <QuestionnaireChoice value="monday">Plain text</QuestionnaireChoice>
        </QuestionnaireChoices>
      </QuestionnaireItem>
      <QuestionnaireActions>
        <QuestionnaireSubmit>Export</QuestionnaireSubmit>
      </QuestionnaireActions>
    </Questionnaire>
  ),
});

export const FreeText = meta.story({
  render: (args) => (
    <Questionnaire {...args}>
      <QuestionnaireItem name="title" required>
        <QuestionnaireTitle>What is the document called?</QuestionnaireTitle>
        <QuestionnaireInput
          aria-label="Document title"
          placeholder="Quarterly report"
        />
      </QuestionnaireItem>
      <QuestionnaireActions>
        <QuestionnaireSubmit>Continue</QuestionnaireSubmit>
      </QuestionnaireActions>
    </Questionnaire>
  ),
});

export const Invalid = meta.story({
  render: (args) => (
    <Questionnaire {...args}>
      <QuestionnaireItem name="time" required invalid>
        <QuestionnaireTitle>Which format do you prefer?</QuestionnaireTitle>
        <QuestionnaireChoices>
          <QuestionnaireChoice value="morning">Markdown</QuestionnaireChoice>
          <QuestionnaireChoice value="afternoon">PDF</QuestionnaireChoice>
        </QuestionnaireChoices>
        <QuestionnaireError>Choose a format to continue.</QuestionnaireError>
      </QuestionnaireItem>
      <QuestionnaireActions>
        <QuestionnaireSubmit>Export</QuestionnaireSubmit>
      </QuestionnaireActions>
    </Questionnaire>
  ),
});

export const MultiStep = meta.story({
  args: {
    items: [
      { name: "time", required: true },
      { name: "channels" },
      { name: "note" },
    ],
  },
  render: (args) => (
    <Questionnaire {...args}>
      <QuestionnaireProgress />
      <QuestionnaireItem name="time" required>
        <QuestionnaireTitle>Which format do you prefer?</QuestionnaireTitle>
        <QuestionnaireChoices>
          <QuestionnaireChoice value="morning">Markdown</QuestionnaireChoice>
          <QuestionnaireChoice value="afternoon">PDF</QuestionnaireChoice>
          <QuestionnaireChoice value="monday">Plain text</QuestionnaireChoice>
        </QuestionnaireChoices>
      </QuestionnaireItem>
      <QuestionnaireItem name="channels" multiple>
        <QuestionnaireTitle>How should I notify you?</QuestionnaireTitle>
        <QuestionnaireChoices>
          <QuestionnaireChoice value="desktop">Desktop notification</QuestionnaireChoice>
          <QuestionnaireChoice value="email">Email</QuestionnaireChoice>
        </QuestionnaireChoices>
      </QuestionnaireItem>
      <QuestionnaireItem name="note">
        <QuestionnaireTitle>Anything to add?</QuestionnaireTitle>
        <QuestionnaireInput aria-label="Note" placeholder="Include the appendix" />
      </QuestionnaireItem>
      <QuestionnaireActions>
        <QuestionnairePrevious />
        <QuestionnaireSkip />
        <QuestionnaireNext />
        <QuestionnaireSubmit />
      </QuestionnaireActions>
    </Questionnaire>
  ),
});
