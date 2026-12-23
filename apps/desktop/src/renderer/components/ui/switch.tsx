import { Switch as BaseSwitch } from "@base-ui/react/switch";

import { cn } from "@/lib/cn";

const TRACK = "relative inline-flex h-4.5 w-7.5 shrink-0 items-center rounded-full transition-colors duration-150";
const THUMB = "block size-3.5 rounded-full shadow-raised transition-transform duration-200 ease-spring";

function trackTone(checked: boolean) {
  return checked ? "bg-primary" : "bg-subtle-foreground";
}

function thumbTone(checked: boolean) {
  return checked ? "translate-x-3.5 bg-primary-foreground" : "translate-x-0.5 bg-white";
}

export function SwitchTrack({ checked }: { checked: boolean }) {
  return (
    <span aria-hidden className={cn(TRACK, trackTone(checked))}>
      <span className={cn(THUMB, thumbTone(checked))} />
    </span>
  );
}

export function Switch({
  checked,
  onCheckedChange,
  disabled = false,
  ariaLabel,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  ariaLabel: string;
}) {
  return (
    <BaseSwitch.Root
      checked={checked}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      aria-label={ariaLabel}
      className={cn(
        TRACK,
        trackTone(checked),
        "cursor-pointer data-[disabled]:opacity-40 data-[disabled]:cursor-default",
      )}
    >
      <BaseSwitch.Thumb className={cn(THUMB, thumbTone(checked))} />
    </BaseSwitch.Root>
  );
}
