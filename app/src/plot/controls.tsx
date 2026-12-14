// One size for every control in the plot panels: 36px tall, text-sm, the same radius and border.
import { cn } from "@/lib/utils";

export const FIELD =
  "h-9 min-w-0 rounded-control border border-line bg-surface px-2.5 text-sm text-ink placeholder:text-ink-muted/60 focus-visible:outline-2 focus-visible:outline-accent";
export const NUM_FIELD = `${FIELD} text-right font-mono tabular-nums`;
export const ICON_BTN =
  "grid size-9 shrink-0 place-items-center rounded-control text-ink-muted hover:bg-ink/8 hover:text-ink disabled:opacity-30 [&_svg]:size-4";
export const LABEL = "text-[13px] text-ink-muted";
export const VALUE = "font-mono text-[13px] text-ink tabular-nums";

/** A range input with a thick track filled up to the value and a large thumb. */
export function Slider({
  value,
  min,
  max,
  step,
  onChange,
  color,
  className,
  ...rest
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  color?: string;
  className?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "min" | "max" | "step">) {
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
  return (
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className={cn("tm-range", className)}
      style={
        {
          "--pct": `${Math.min(100, Math.max(0, pct))}%`,
          "--fill": color ?? "var(--accent)",
        } as React.CSSProperties
      }
      {...rest}
    />
  );
}

/** Two to four choices side by side, 36px tall: lin / log, perspective / ortho. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  className,
}: {
  value: T;
  options: { value: T; label: React.ReactNode; title?: string }[];
  onChange: (v: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <fieldset
      aria-label={label}
      className={cn(
        "flex h-9 shrink-0 rounded-control border border-line bg-surface-sunken p-0.5",
        className,
      )}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          title={o.title}
          aria-label={typeof o.label === "string" ? `${label}: ${o.label}` : label}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "min-w-10 flex-1 rounded-[calc(var(--radius-control,6px)-2px)] px-2.5 text-[13px] whitespace-nowrap",
            value === o.value
              ? "bg-surface-raised font-medium text-ink shadow-sm"
              : "text-ink-muted hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </fieldset>
  );
}

/** A window with its left or right column; the column is filled while that panel is open. */
export function PanelGlyph({ side, open }: { side: "left" | "right"; open: boolean }) {
  const x = side === "left" ? 2.5 : 10;
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      <rect x="1.75" y="2.75" width="12.5" height="10.5" rx="2" />
      <rect
        x={x}
        y="3.5"
        width="3.5"
        height="9"
        rx="0.75"
        fill={open ? "currentColor" : "none"}
        stroke="none"
      />
      <path d={side === "left" ? "M6 3v10" : "M10 3v10"} />
    </svg>
  );
}

/** A tab down one edge of the window that reopens a closed side panel. */
export function EdgeTab({
  side,
  label,
  hint,
  onClick,
  shortcut,
}: {
  side: "left" | "right";
  label: string;
  hint: string;
  onClick: () => void;
  shortcut?: string;
}) {
  return (
    <button
      type="button"
      title={hint}
      aria-label={hint}
      data-shortcut={shortcut}
      data-edge-tab={side}
      onClick={onClick}
      className={cn(
        "flex w-9 shrink-0 flex-col items-center gap-2 bg-accent/8 py-3 text-ink transition-colors hover:bg-accent/20 hover:text-accent [&_svg]:size-[18px]",
        side === "left" ? "border-r border-line" : "border-l border-line",
      )}
    >
      <PanelGlyph side={side} open={false} />
      <span className="text-[13px] font-medium tracking-wide [writing-mode:vertical-rl]">{label}</span>
    </button>
  );
}
