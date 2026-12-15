import { FileTextIcon, ImageIcon, TriangleAlertIcon, XIcon } from "lucide-react";
import { fn } from "storybook/test";

import preview from "../../.storybook/preview";
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentGroup,
  AttachmentMedia,
  AttachmentTitle,
  AttachmentTrigger,
} from "./attachment";
import { Spinner } from "./spinner";

const previewImage =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    "<svg xmlns='http://www.w3.org/2000/svg' width='96' height='96'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#f59e0b'/><stop offset='1' stop-color='#6366f1'/></linearGradient></defs><rect width='96' height='96' fill='url(#g)'/></svg>",
  );

const meta = preview.meta({
  title: "Chat/Attachment",
  component: Attachment,
  argTypes: {
    state: {
      control: "select",
      options: ["idle", "uploading", "processing", "error", "done"],
    },
    size: { control: "select", options: ["default", "sm", "xs"] },
    orientation: { control: "select", options: ["horizontal", "vertical"] },
  },
  args: { state: "done", size: "default", orientation: "horizontal" },
});

export const Default = meta.story({
  render: (args) => (
    <Attachment {...args}>
      <AttachmentMedia>
        <FileTextIcon />
      </AttachmentMedia>
      <AttachmentContent>
        <AttachmentTitle>weekly-plan.pdf</AttachmentTitle>
        <AttachmentDescription>PDF, 240 KB</AttachmentDescription>
      </AttachmentContent>
    </Attachment>
  ),
});

export const States = meta.story({
  render: (args) => (
    <div className="flex flex-col items-start gap-3">
      <Attachment {...args} state="idle">
        <AttachmentMedia>
          <FileTextIcon />
        </AttachmentMedia>
        <AttachmentContent>
          <AttachmentTitle>Waiting to upload</AttachmentTitle>
          <AttachmentDescription>Idle</AttachmentDescription>
        </AttachmentContent>
      </Attachment>
      <Attachment {...args} state="uploading">
        <AttachmentMedia>
          <Spinner />
        </AttachmentMedia>
        <AttachmentContent>
          <AttachmentTitle>Uploading notes.md</AttachmentTitle>
          <AttachmentDescription>42%</AttachmentDescription>
        </AttachmentContent>
      </Attachment>
      <Attachment {...args} state="processing">
        <AttachmentMedia>
          <Spinner />
        </AttachmentMedia>
        <AttachmentContent>
          <AttachmentTitle>Reading receipt.png</AttachmentTitle>
          <AttachmentDescription>Processing</AttachmentDescription>
        </AttachmentContent>
      </Attachment>
      <Attachment {...args} state="error">
        <AttachmentMedia>
          <TriangleAlertIcon />
        </AttachmentMedia>
        <AttachmentContent>
          <AttachmentTitle>contract.docx</AttachmentTitle>
          <AttachmentDescription>Upload failed</AttachmentDescription>
        </AttachmentContent>
      </Attachment>
      <Attachment {...args} state="done">
        <AttachmentMedia>
          <FileTextIcon />
        </AttachmentMedia>
        <AttachmentContent>
          <AttachmentTitle>weekly-plan.pdf</AttachmentTitle>
          <AttachmentDescription>Ready</AttachmentDescription>
        </AttachmentContent>
      </Attachment>
    </div>
  ),
});

export const Sizes = meta.story({
  render: (args) => (
    <div className="flex flex-col items-start gap-3">
      {(["default", "sm", "xs"] as const).map((size) => (
        <Attachment key={size} {...args} size={size}>
          <AttachmentMedia>
            <FileTextIcon />
          </AttachmentMedia>
          <AttachmentContent>
            <AttachmentTitle>weekly-plan.pdf</AttachmentTitle>
            <AttachmentDescription>Size {size}</AttachmentDescription>
          </AttachmentContent>
        </Attachment>
      ))}
    </div>
  ),
});

export const Vertical = meta.story({
  args: { orientation: "vertical" },
  render: (args) => (
    <div className="flex items-start gap-3">
      <Attachment {...args}>
        <AttachmentMedia variant="image">
          <img src={previewImage} alt="Whiteboard photo" />
        </AttachmentMedia>
        <AttachmentContent>
          <AttachmentTitle>whiteboard.png</AttachmentTitle>
          <AttachmentDescription>1.2 MB</AttachmentDescription>
        </AttachmentContent>
      </Attachment>
      <Attachment {...args}>
        <AttachmentMedia>
          <ImageIcon />
        </AttachmentMedia>
        <AttachmentContent>
          <AttachmentTitle>sketch.png</AttachmentTitle>
          <AttachmentDescription>380 KB</AttachmentDescription>
        </AttachmentContent>
      </Attachment>
    </div>
  ),
});

export const ImageMedia = meta.story({
  render: (args) => (
    <div className="flex flex-col items-start gap-3">
      <Attachment {...args} state="processing">
        <AttachmentMedia variant="image">
          <img src={previewImage} alt="Receipt preview" />
        </AttachmentMedia>
        <AttachmentContent>
          <AttachmentTitle>receipt.png</AttachmentTitle>
          <AttachmentDescription>Processing</AttachmentDescription>
        </AttachmentContent>
      </Attachment>
      <Attachment {...args}>
        <AttachmentMedia variant="image">
          <img src={previewImage} alt="Receipt preview" />
        </AttachmentMedia>
        <AttachmentContent>
          <AttachmentTitle>receipt.png</AttachmentTitle>
          <AttachmentDescription>Ready</AttachmentDescription>
        </AttachmentContent>
      </Attachment>
    </div>
  ),
});

export const WithActions = meta.story({
  render: (args) => (
    <Attachment {...args}>
      <AttachmentMedia>
        <FileTextIcon />
      </AttachmentMedia>
      <AttachmentContent>
        <AttachmentTitle>weekly-plan.pdf</AttachmentTitle>
        <AttachmentDescription>PDF, 240 KB</AttachmentDescription>
      </AttachmentContent>
      <AttachmentActions>
        <AttachmentAction aria-label="Remove attachment" onClick={fn()}>
          <XIcon />
        </AttachmentAction>
      </AttachmentActions>
    </Attachment>
  ),
});

export const Interactive = meta.story({
  render: (args) => (
    <Attachment {...args}>
      <AttachmentMedia>
        <FileTextIcon />
      </AttachmentMedia>
      <AttachmentContent>
        <AttachmentTitle>weekly-plan.pdf</AttachmentTitle>
        <AttachmentDescription>Open preview</AttachmentDescription>
      </AttachmentContent>
      <AttachmentTrigger aria-label="Open weekly-plan.pdf" onClick={fn()} />
    </Attachment>
  ),
});

export const Group = meta.story({
  render: (args) => (
    <div className="w-80">
      <AttachmentGroup>
        <Attachment {...args} orientation="vertical">
          <AttachmentMedia variant="image">
            <img src={previewImage} alt="Whiteboard photo" />
          </AttachmentMedia>
          <AttachmentContent>
            <AttachmentTitle>whiteboard.png</AttachmentTitle>
            <AttachmentDescription>1.2 MB</AttachmentDescription>
          </AttachmentContent>
        </Attachment>
        <Attachment {...args} orientation="vertical">
          <AttachmentMedia>
            <FileTextIcon />
          </AttachmentMedia>
          <AttachmentContent>
            <AttachmentTitle>weekly-plan.pdf</AttachmentTitle>
            <AttachmentDescription>240 KB</AttachmentDescription>
          </AttachmentContent>
        </Attachment>
        <Attachment {...args} orientation="vertical">
          <AttachmentMedia>
            <FileTextIcon />
          </AttachmentMedia>
          <AttachmentContent>
            <AttachmentTitle>notes.md</AttachmentTitle>
            <AttachmentDescription>4 KB</AttachmentDescription>
          </AttachmentContent>
        </Attachment>
        <Attachment {...args} orientation="vertical">
          <AttachmentMedia>
            <FileTextIcon />
          </AttachmentMedia>
          <AttachmentContent>
            <AttachmentTitle>invoice.pdf</AttachmentTitle>
            <AttachmentDescription>88 KB</AttachmentDescription>
          </AttachmentContent>
        </Attachment>
      </AttachmentGroup>
    </div>
  ),
});
