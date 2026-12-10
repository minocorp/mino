import type { ButtonHTMLAttributes } from "react";

import { cn } from "../lib/utils";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "solid" | "ghost";
};

export function Button({ variant = "solid", className, ...props }: ButtonProps) {
  const variants = {
    solid: "bg-raised text-text hover:bg-hover",
    ghost: "text-muted hover:bg-hover",
  };
  return <button className={cn("rounded-md px-3 py-1.5 text-sm", variants[variant], className)} {...props} />;
}
