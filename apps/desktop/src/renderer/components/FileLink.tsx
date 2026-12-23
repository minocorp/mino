import type { MouseEvent, ReactNode } from "react";

import { openFileReference } from "@/actions/files";
import { useCanViewFiles } from "@/state/activeItem";

export function FileLink({
  reference,
  className,
  children,
}: {
  reference: string;
  className?: string;
  children: ReactNode;
}) {
  const canView = useCanViewFiles();
  if (!canView) {
    return (
      <span title={reference} className={className}>
        {children}
      </span>
    );
  }

  const open = (event: MouseEvent) => {
    event.preventDefault();
    void openFileReference(reference);
  };

  return (
    <a href="#" title={reference} draggable={false} onClick={open} className={`${className ?? ""} hover:underline`}>
      {children}
    </a>
  );
}
