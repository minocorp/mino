import * as React from "react"

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@mino/ui/components/context-menu"

const TEXT_FIELD = "input, textarea, [contenteditable=true]"

type MenuAction = {
  label: string
  hint?: string
  isDestructive?: boolean
  run: () => void
}

type ActionMenuProps = React.ComponentProps<typeof ContextMenuTrigger> & {
  groups?: readonly (readonly MenuAction[])[]
}

function ActionMenu({ groups = [], ...props }: ActionMenuProps) {
  const menu = React.useRef<HTMLDivElement>(null)
  const [pointed, setPointed] = React.useState<MenuAction[][]>([])
  const shown = [...pointed, ...groups].filter((group) => group.length > 0)

  const point: ActionMenuProps["onContextMenu"] = (event) => {
    if (!(event.target instanceof Element)) {
      return
    }
    if (event.target.closest(TEXT_FIELD)) {
      event.stopPropagation()
      event.preventBaseUIHandler()
      return
    }
    const found = [linkActions(event.target), selectionActions(event.target)]
    setPointed(found)
    if ([...found, ...groups].every((group) => group.length === 0)) {
      event.preventDefault()
      event.preventBaseUIHandler()
    }
  }

  return (
    <ContextMenu>
      <ContextMenuTrigger data-slot="action-menu" onContextMenu={point} {...props} />
      <ContextMenuContent
        ref={menu}
        className="min-w-48"
        finalFocus={() => isFocusFree(menu.current)}
        onContextMenu={(event) => event.preventDefault()}
      >
        {shown.map((group, index) => (
          <React.Fragment key={group[0].label}>
            {index > 0 && <ContextMenuSeparator />}
            <ContextMenuGroup>
              {group.map(({ label, hint, isDestructive, run }) => (
                <ContextMenuItem
                  key={label}
                  variant={isDestructive ? "destructive" : "default"}
                  onClick={run}
                >
                  {label}
                  {hint && (
                    <span className="ml-auto pl-4 text-xs text-muted-foreground">
                      {hint}
                    </span>
                  )}
                </ContextMenuItem>
              ))}
            </ContextMenuGroup>
          </React.Fragment>
        ))}
      </ContextMenuContent>
    </ContextMenu>
  )
}

function isFocusFree(menu: HTMLElement | null): boolean {
  const focused = document.activeElement
  return focused === document.body || !!menu?.contains(focused)
}

function copyAction(label: string, text: string): MenuAction {
  return { label, run: () => void navigator.clipboard.writeText(text) }
}

function linkActions(target: Element): MenuAction[] {
  const link = target.closest<HTMLAnchorElement>("a[href]")
  return link
    ? [
        { label: "Open link", run: () => link.click() },
        copyAction("Copy link", link.href),
      ]
    : []
}

function selectionActions(target: Element): MenuAction[] {
  const selection = window.getSelection()
  const text = selection?.containsNode(target, true) ? selection.toString() : ""
  return text.trim() ? [copyAction("Copy", text)] : []
}

export { ActionMenu, copyAction, type MenuAction }
