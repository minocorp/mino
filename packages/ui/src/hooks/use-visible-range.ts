import * as React from "react"

type VisibleRange = {
  start: number
  end: number
}

const OVERSCAN_PX = 800
const FIRST_PAINT_ROWS = 60
const SCROLLING = /^(auto|scroll|overlay)$/

function offsetsOf(heights: readonly number[]): number[] {
  const offsets = [0]
  for (const height of heights) {
    offsets.push(offsets[offsets.length - 1] + height)
  }
  return offsets
}

function useVisibleRange(
  content: React.RefObject<HTMLElement | null>,
  offsets: readonly number[]
): VisibleRange {
  const count = offsets.length - 1
  const [range, setRange] = React.useState<VisibleRange>(() => ({
    start: 0,
    end: Math.min(count, FIRST_PAINT_ROWS),
  }))

  React.useLayoutEffect(() => {
    const element = content.current
    if (!element) {
      return
    }
    const viewport = scrollParentOf(element)
    const measure = () => {
      const viewportTop = viewport?.getBoundingClientRect().top ?? 0
      const top = element.getBoundingClientRect().top - viewportTop
      const height = viewport?.clientHeight ?? window.innerHeight
      const next = {
        start: rowAt(offsets, -top - OVERSCAN_PX),
        end: Math.min(count, rowAt(offsets, height - top + OVERSCAN_PX) + 1),
      }
      setRange((current) =>
        current.start === next.start && current.end === next.end
          ? current
          : next
      )
    }

    measure()
    const scroller: HTMLElement | Window = viewport ?? window
    scroller.addEventListener("scroll", measure, { passive: true })
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    const around = viewport ?? document.documentElement
    observer.observe(around)
    if (around.firstElementChild) {
      observer.observe(around.firstElementChild)
    }
    return () => {
      scroller.removeEventListener("scroll", measure)
      observer.disconnect()
    }
  }, [content, offsets, count])

  return {
    start: Math.min(range.start, count),
    end: Math.min(range.end, count),
  }
}

function rowAt(offsets: readonly number[], y: number) {
  let low = 0
  let high = offsets.length - 2
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if (offsets[middle] <= y) {
      low = middle
    } else {
      high = middle - 1
    }
  }
  return Math.max(low, 0)
}

function scrollParentOf(element: HTMLElement): HTMLElement | null {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (SCROLLING.test(getComputedStyle(parent).overflowY)) {
      return parent
    }
  }
  return null
}

export { offsetsOf, useVisibleRange, type VisibleRange }
