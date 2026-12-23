import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/cn";

export function TextField({
  leading,
  isMono = false,
  size = "md",
  className,
  ...props
}: Omit<ComponentProps<"input">, "size"> & { leading?: ReactNode; isMono?: boolean; size?: "sm" | "md" }) {
  return (
    <label
      className={cn(
        "flex min-w-0 items-center gap-1.5 bg-background text-foreground transition-shadow cursor-text",
        "shadow-[inset_0_0_0_1px_var(--input)] focus-within:shadow-[inset_0_0_0_1px_var(--ring),0_0_0_3px_color-mix(in_oklch,var(--ring)_22%,transparent)]",
        size === "sm" ? "h-6 px-2 rounded-md text-label" : "h-8 px-2.5 rounded-md text-ui",
        className,
      )}
    >
      {leading}
      <input
        type="text"
        spellCheck={false}
        className={cn("w-full min-w-0 flex-1 bg-transparent outline-none", isMono && "font-mono text-label")}
        {...props}
      />
    </label>
  );
}
