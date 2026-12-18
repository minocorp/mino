import * as React from "react"
import { cn } from "cn"
import ReactMarkdown, { type Components } from "react-markdown"
import remarkGfm from "remark-gfm"

import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockLine,
} from "@mino/ui/components/code-block"
import { useHighlightedCode } from "@mino/ui/hooks/use-highlighted-code"

const plugins = [remarkGfm]
const WEB_ADDRESS = /^(https?|mailto):/i
const FENCE = /^ {0,3}(`{3,}|~{3,})/
const INDENTED = /^[ \t]/

const components: Components = {
  a: ({ href = "", children }) =>
    WEB_ADDRESS.test(href) ? (
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className="underline decoration-muted-foreground/50 underline-offset-4 hover:decoration-foreground"
      >
        {children}
      </a>
    ) : (
      <span title={href} className="font-medium">
        {children}
      </span>
    ),
  blockquote: ({ children }) => (
    <blockquote className="space-y-3 border-l-2 pl-4 text-muted-foreground">
      {children}
    </blockquote>
  ),
  code: ({ children }) => (
    <code className="rounded-sm bg-muted px-1 py-0.5 font-mono text-xs wrap-anywhere">
      {children}
    </code>
  ),
  h1: ({ children }) => <h2 className="font-semibold">{children}</h2>,
  h2: ({ children }) => <h3 className="font-semibold">{children}</h3>,
  h3: ({ children }) => <h4 className="font-medium">{children}</h4>,
  h4: ({ children }) => <h5 className="font-medium">{children}</h5>,
  h5: ({ children }) => <h6 className="font-medium">{children}</h6>,
  h6: ({ children }) => <h6 className="font-medium">{children}</h6>,
  hr: () => <hr className="border-border" />,
  img: ({ src, alt }) =>
    typeof src === "string" && WEB_ADDRESS.test(src) ? (
      <a
        href={src}
        target="_blank"
        rel="noreferrer"
        className="underline decoration-muted-foreground/50 underline-offset-4 hover:decoration-foreground"
      >
        {alt || src}
      </a>
    ) : (
      <span className="font-medium">{alt}</span>
    ),
  li: ({ children }) => <li className="space-y-1 pl-1">{children}</li>,
  ol: ({ children, start }) => (
    <ol start={start} className="list-decimal space-y-1 pl-5">
      {children}
    </ol>
  ),
  pre: ({ children }) => <MarkdownCodeBlock>{children}</MarkdownCodeBlock>,
  table: ({ children }) => (
    <div className="overflow-x-auto" tabIndex={0}>
      <table className="w-full text-left">{children}</table>
    </div>
  ),
  td: ({ children }) => (
    <td className="border-b py-2 pr-4 align-top">{children}</td>
  ),
  th: ({ children }) => (
    <th className="border-b py-2 pr-4 font-medium">{children}</th>
  ),
  ul: ({ children }) => (
    <ul className="list-disc space-y-1 pl-5">{children}</ul>
  ),
}

const Markdown = React.memo(function Markdown({
  className,
  children,
}: {
  className?: string
  children: string
}) {
  const blocks = React.useMemo(() => blocksOf(children), [children])

  return (
    <div
      data-slot="markdown"
      className={cn("space-y-3 text-sm leading-relaxed break-keep wrap-anywhere", className)}
    >
      {blocks.map((block, index) => (
        <MarkdownBlock key={index}>{block}</MarkdownBlock>
      ))}
    </div>
  )
})

const MarkdownBlock = React.memo(function MarkdownBlock({
  children,
}: {
  children: string
}) {
  return (
    <ReactMarkdown remarkPlugins={plugins} components={components}>
      {children}
    </ReactMarkdown>
  )
})

function blocksOf(text: string) {
  const blocks: string[] = []
  let current: string[] = []
  let fence: string | null = null
  let isAfterBlank = false

  for (const line of text.split("\n")) {
    const marker = FENCE.exec(line)?.[1]
    if (fence === null && line.trim() === "") {
      isAfterBlank = current.length > 0
      continue
    }
    if (fence === null && isAfterBlank && !INDENTED.test(line)) {
      blocks.push(current.join("\n"))
      current = []
    } else if (isAfterBlank) {
      current.push("")
    }
    isAfterBlank = false
    current.push(line)
    if (marker && fence === null) {
      fence = marker[0]
    } else if (marker && marker[0] === fence) {
      fence = null
    }
  }

  if (current.length > 0) {
    blocks.push(current.join("\n"))
  }
  return blocks
}

function MarkdownCodeBlock({ children }: { children?: React.ReactNode }) {
  const { code, language } = readCode(children)
  const lines = useHighlightedCode(code, language)

  return (
    <CodeBlock size="sm">
      <CodeBlockContent>
        {lines.map((line, index) => (
          <CodeBlockLine key={index}>{line}</CodeBlockLine>
        ))}
      </CodeBlockContent>
      <CodeBlockActions>
        <CodeBlockCopyButton value={code} />
      </CodeBlockActions>
    </CodeBlock>
  )
}

function readCode(children: React.ReactNode) {
  if (
    !React.isValidElement<{ className?: string; children?: React.ReactNode }>(
      children
    )
  ) {
    return { code: "", language: "text" }
  }

  const { className, children: code } = children.props

  return {
    code: String(code ?? "").replace(/\n$/, ""),
    language: /language-(\S+)/.exec(className ?? "")?.[1] ?? "text",
  }
}

export { Markdown }
