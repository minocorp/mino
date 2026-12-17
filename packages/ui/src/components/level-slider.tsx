import { cn } from "cn"

const glide =
  "transition-[left,width,background-color,scale] duration-260 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"

function LevelSlider({
  className,
  levels,
  value,
  onValueChange,
  "aria-label": label,
}: {
  className?: string
  levels: readonly string[]
  value: number
  onValueChange: (value: number) => void
  "aria-label": string
}) {
  const last = Math.max(levels.length - 1, 1)

  return (
    <div data-slot="level-slider" className={cn("relative h-6", className)}>
      <input
        type="range"
        aria-label={label}
        aria-valuetext={levels[value]}
        min={0}
        max={levels.length - 1}
        step={1}
        value={value}
        onChange={(event) => onValueChange(event.target.valueAsNumber)}
        className="peer absolute inset-0 z-10 m-0 size-full cursor-pointer opacity-0"
      />
      <span className="pointer-events-none absolute inset-0 rounded-full bg-input ring-ring/50 peer-focus-visible:ring-2" />
      <span
        className={cn(
          "pointer-events-none absolute inset-y-0 left-0 rounded-full",
          glide
        )}
        style={{
          width: along(value / last, 24),
          backgroundColor: fillOf(value / last),
        }}
      />
      {levels.map((level, index) => (
        <span
          key={level}
          className={cn(
            "pointer-events-none absolute top-2.5 size-1 -translate-x-1/2 rounded-full transition-colors duration-200 motion-reduce:transition-none",
            index < value && "bg-primary-foreground/50",
            index === value && "bg-transparent",
            index > value && "bg-muted-foreground/60"
          )}
          style={{ left: along(index / last, 12) }}
        />
      ))}
      <span
        className={cn(
          "pointer-events-none absolute top-0.5 size-5 -translate-x-1/2 rounded-full bg-primary-foreground shadow-sm peer-hover:scale-105 peer-active:scale-110",
          glide
        )}
        style={{ left: along(value / last, 12) }}
      />
    </div>
  )
}

function along(ratio: number, start: number) {
  return `calc(${start}px + ${ratio} * (100% - 24px))`
}

function fillOf(ratio: number) {
  return `oklch(from var(--primary) calc(l + ${(ratio - 0.5) * 0.12}) c h)`
}

export { LevelSlider }
