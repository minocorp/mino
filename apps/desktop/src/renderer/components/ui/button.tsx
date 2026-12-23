import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/cn";
import { Tooltip } from "./tooltip";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-medium select-none cursor-pointer transition-[background-color,color,opacity,transform] active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none",
  {
    variants: {
      variant: {
        primary:
          "bg-primary text-primary-foreground hover:bg-primary/88 disabled:bg-state-active disabled:text-subtle-foreground disabled:opacity-100",
        secondary: "bg-state-selected text-foreground hover:bg-state-active",
        ghost: "text-muted-foreground hover:bg-state-hover hover:text-foreground",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/88",
      },
      size: {
        xs: "h-5.5 px-2.5 text-label",
        sm: "h-7 px-3 text-ui",
        md: "h-8 px-3.5 text-ui",
      },
    },
    defaultVariants: { variant: "ghost", size: "sm" },
  },
);

type ButtonProps = ComponentProps<"button"> & VariantProps<typeof buttonVariants>;

export function Button({ className, variant, size, ...props }: ButtonProps) {
  return <button type="button" className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

const iconButtonVariants = cva(
  "inline-flex shrink-0 items-center justify-center rounded-full select-none cursor-pointer transition-[background-color,color,opacity,transform] active:scale-[0.94] disabled:opacity-35 disabled:pointer-events-none data-[popup-open]:bg-state-active data-[popup-open]:text-foreground",
  {
    variants: {
      variant: {
        ghost: "text-muted-foreground hover:bg-state-hover hover:text-foreground active:bg-state-active",
        primary:
          "bg-primary text-primary-foreground hover:bg-primary/88 disabled:bg-state-active disabled:text-subtle-foreground disabled:opacity-100",
      },
      size: {
        xs: "size-4.5 [&_svg]:size-3",
        sm: "size-5.5 [&_svg]:size-3.5",
        md: "size-7 [&_svg]:size-4",
      },
      isActive: { true: "bg-state-selected text-foreground hover:bg-state-active", false: "" },
    },
    defaultVariants: { variant: "ghost", size: "md", isActive: false },
  },
);

type IconButtonProps = Omit<ComponentProps<"button">, "children" | "title"> &
  VariantProps<typeof iconButtonVariants> & {
    children: ReactNode;
    label: string;
    keys?: string;
  };

export function IconButton({
  children,
  label,
  keys,
  variant,
  size,
  isActive,
  className,
  disabled,
  ...props
}: IconButtonProps) {
  return (
    <Tooltip label={label} keys={keys}>
      <button
        type="button"
        aria-label={label}
        disabled={disabled}
        className={cn(iconButtonVariants({ variant, size, isActive }), className)}
        {...props}
      >
        {children}
      </button>
    </Tooltip>
  );
}
