import * as React from "react"
import { cva } from "class-variance-authority"
import { cn } from "cn"

import { useHighlightedCode } from "@mino/ui/hooks/use-highlighted-code"
import { offsetsOf, useVisibleRange } from "@mino/ui/hooks/use-visible-range"

type DiffLineKind = "context" | "added" | "removed" | "gap"

type DiffLine = {
  kind: DiffLineKind
  text: string
  number?: number
}

const WINDOWED_LINES = 400
const LINE_PX = 20
const GAP_PX = 16

const diffLineVariants = cva("flex border-l-2", {
  variants: {
    kind: {
      context: "border-transparent",
      added: "border-success bg-success/10",
      removed: "border-destructive bg-destructive/10",
      gap: "border-transparent bg-muted/50",
    },
    layout: {
      wrapped: "min-h-5 data-[kind=gap]:my-1 data-[kind=gap]:min-h-2",
      windowed: "h-5 data-[kind=gap]:h-4",
    },
  },
})

const spokenKinds: Partial<Record<DiffLineKind, string>> = {
  added: "Added",
  removed: "Removed",
}

type DiffProps = Omit<React.ComponentProps<"div">, "children"> & {
  lines: readonly DiffLine[]
  language: string
}

function Diff({ lines, ...props }: DiffProps) {
  return lines.length > WINDOWED_LINES ? (
    <WindowedDiff lines={lines} {...props} />
  ) : (
    <WrappedDiff lines={lines} {...props} />
  )
}

function WrappedDiff({ className, lines, language, ...props }: DiffProps) {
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
        <DiffRow key={index} line={line} layout="wrapped">
          <DiffText indent={indentOf(line.text)}>
            {highlighted[index] ?? line.text}
          </DiffText>
        </DiffRow>
      ))}
    </div>
  )
}

function WindowedDiff({
  className,
  lines,
  language: _language,
  ...props
}: DiffProps) {
  const content = React.useRef<HTMLDivElement>(null)
  const offsets = React.useMemo(
    () => offsetsOf(lines.map((line) => (line.kind === "gap" ? GAP_PX : LINE_PX))),
    [lines]
  )
  const { start, end } = useVisibleRange(content, offsets)
  const total = offsets[offsets.length - 1]

  return (
    <div
      data-slot="diff"
      data-windowed=""
      tabIndex={0}
      className={cn(
        "scrollbar-thin overflow-x-auto overflow-y-hidden font-mono text-xs leading-5 outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
        className
      )}
      {...props}
    >
      <div
        ref={content}
        className="min-w-max"
        style={{ paddingTop: offsets[start], paddingBottom: total - offsets[end] }}
      >
        {lines.slice(start, end).map((line, index) => (
          <DiffRow key={start + index} line={line} layout="windowed">
            <span className="pr-3 whitespace-pre">{line.text}</span>
          </DiffRow>
        ))}
      </div>
    </div>
  )
}

function DiffRow({
  line,
  layout,
  children,
}: {
  line: DiffLine
  layout: "wrapped" | "windowed"
  children: React.ReactNode
}) {
  return (
    <div
      data-slot="diff-line"
      data-kind={line.kind}
      className={diffLineVariants({ kind: line.kind, layout })}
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
          {children}
        </>
      )}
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
