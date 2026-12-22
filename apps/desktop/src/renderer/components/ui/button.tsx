import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes, ReactNode } from "react";

import { cn } from "../../lib/utils";

export const buttonVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap font-medium transition-colors duration-100 ease-out cursor-pointer select-none disabled:opacity-35 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-foreground hover:bg-primary/90 active:bg-primary/80",
        inverted: "bg-foreground text-background hover:bg-foreground/90 active:bg-foreground/80",
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        outline: "border border-input bg-transparent text-foreground hover:bg-accent/65 active:bg-accent",
        ghost: "bg-transparent text-muted-foreground hover:bg-accent/65 hover:text-foreground active:bg-accent",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90 active:bg-destructive/80",
        surface: "bg-transparent text-foreground hover:bg-accent/60 active:bg-accent",
        sidebarSurface: "bg-transparent text-foreground hover:bg-sidebar-accent/60 active:bg-sidebar-accent",
      },
      size: {
        xs: "h-[24px] px-2 text-xs",
        compact: "h-[28px] px-3 text-[13px]",
        sm: "h-[32px] px-3 text-[14px]",
        default: "h-[36px] px-4 text-[14px]",
        icon: "h-[28px] w-[28px] p-0",
      },
      contour: {
        rounded: "rounded-md",
        circle: "rounded-full",
        capsule: "rounded-full",
      },
    },
    defaultVariants: {
      variant: "ghost",
      size: "sm",
      contour: "rounded",
    },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  isActive?: boolean;
}

export function Button({ className, variant, size, contour, isActive, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={cn(
        buttonVariants({ variant, size, contour }),
        isActive && variant === "ghost" && "bg-accent text-foreground",
        isActive && variant === "surface" && "bg-accent",
        isActive && variant === "sidebarSurface" && "bg-sidebar-accent",
        className,
      )}
      {...props}
    />
  );
}

export function IconButton({
  children,
  label,
  side = 28,
  isActive = false,
  className,
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  children: ReactNode;
  label: string;
  side?: number;
  isActive?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      style={{ width: side, height: side }}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full transition-colors duration-100 ease-out cursor-pointer select-none disabled:opacity-35 disabled:pointer-events-none",
        isActive
          ? "bg-accent text-foreground"
          : "text-muted-foreground hover:bg-accent/65 hover:text-foreground active:bg-accent",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
