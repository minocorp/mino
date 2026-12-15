import { fn } from "storybook/test";

import preview from "../../.storybook/preview";
import { Field, FieldDescription, FieldError } from "./field";
import { InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot } from "./input-otp";
import { Label } from "./label";

type OtpDemoProps = {
  length?: number;
  split?: boolean;
  id?: string;
  disabled?: boolean;
  invalid?: boolean;
  defaultValue?: string;
  "aria-label"?: string;
  onChange?: (value: string) => void;
  onComplete?: (value: string) => void;
};

function OtpDemo({ length = 6, split = false, invalid = false, ...rest }: OtpDemoProps) {
  const slots = Array.from({ length }, (_, index) => index);
  const half = length / 2;
  const slot = (index: number) => <InputOTPSlot key={index} index={index} aria-invalid={invalid || undefined} />;
  return (
    <InputOTP maxLength={length} aria-invalid={invalid || undefined} {...rest}>
      {split ? (
        <>
          <InputOTPGroup>{slots.slice(0, half).map(slot)}</InputOTPGroup>
          <InputOTPSeparator />
          <InputOTPGroup>{slots.slice(half).map(slot)}</InputOTPGroup>
        </>
      ) : (
        <InputOTPGroup>{slots.map(slot)}</InputOTPGroup>
      )}
    </InputOTP>
  );
}

const meta = preview.meta({
  title: "Inputs/InputOTP",
  component: OtpDemo,
  args: {
    length: 6,
    "aria-label": "Verification code",
    onChange: fn(),
    onComplete: fn(),
  },
  argTypes: {
    disabled: { control: "boolean" },
    invalid: { control: "boolean" },
    split: { control: "boolean" },
    length: { control: "number" },
  },
});

export const Default = meta.story();

export const WithSeparator = meta.story({ args: { split: true } });

export const FourDigits = meta.story({
  args: { length: 4, "aria-label": "App passcode" },
});

export const Prefilled = meta.story({ args: { defaultValue: "482" } });

export const Disabled = meta.story({ args: { disabled: true, defaultValue: "123" } });

export const Invalid = meta.story({
  render: (args) => (
    <Field data-invalid className="w-fit">
      <Label htmlFor="otp-invalid">Verification code</Label>
      <OtpDemo {...args} id="otp-invalid" aria-label={undefined} invalid defaultValue="123456" />
      <FieldError>That code is incorrect or expired.</FieldError>
    </Field>
  ),
});

export const WithLabel = meta.story({
  render: (args) => (
    <Field className="w-fit">
      <Label htmlFor="otp-field">Verification code</Label>
      <OtpDemo {...args} id="otp-field" aria-label={undefined} split />
      <FieldDescription>Enter the 6-digit code we emailed you.</FieldDescription>
    </Field>
  ),
});
