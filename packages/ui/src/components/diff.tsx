import * as React from "react"
import { cva } from "class-variance-authority"
import { cn } from "cn"

import { useHighlightedCode } from "@mino/ui/hooks/use-highlighted-code"

type DiffLineKind = "context" | "added" | "removed" | "gap"

type DiffLine = {
  kind: DiffLineKind
  text: string
  number?: number
}

const diffLineVariants = cva("flex min-h-5 border-l-2", {
  variants: {
    kind: {
      context: "border-transparent",
      added: "border-success bg-success/10",
      removed: "border-destructive bg-destructive/10",
      gap: "my-1 min-h-2 border-transparent bg-muted/50",
    },
  },
})

const spokenKinds: Partial<Record<DiffLineKind, string>> = {
  added: "Added",
  removed: "Removed",
}

function Diff({
  className,
  lines,
  language,
  ...props
}: Omit<React.ComponentProps<"div">, "children"> & {
  lines: readonly DiffLine[]
  language: string
}) {
  const code = React.useMemo(
    () => lines.map((line) => line.text).join("\n"),
    [lines]
  )
  const highlighted = useHighlightedCode(code, language)

  return (
    <div
      data-slot="diff"
      className={cn("font-mono text-xs leading-5", className)}
      {...props}
    >
      {lines.map((line, index) => (
        <div
          key={index}
          data-slot="diff-line"
          data-kind={line.kind}
          className={diffLineVariants({ kind: line.kind })}
        >
          {line.kind === "gap" ? null : (
            <>
              <span className="w-10 shrink-0 pr-3 text-right text-muted-foreground tabular-nums select-none">
                {line.number}
              </span>
              {line.kind in spokenKinds && (
                <span className="sr-only select-none">
                  {spokenKinds[line.kind]}
                </span>
              )}
              <DiffText indent={indentOf(line.text)}>
                {highlighted[index] ?? line.text}
              </DiffText>
            </>
          )}
        </div>
      ))}
    </div>
  )
}

function DiffText({
  indent,
  children,
}: {
  indent: number
  children: React.ReactNode
}) {
  return (
    <span
      className="min-w-0 flex-1 pr-3 wrap-anywhere whitespace-pre-wrap"
      style={{ paddingLeft: `${indent}ch`, textIndent: `-${indent}ch` }}
    >
      {children}
    </span>
  )
}

function indentOf(text: string) {
  return text.length - text.trimStart().length + 2
}

export { Diff, type DiffLine }
