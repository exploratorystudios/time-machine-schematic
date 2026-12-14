// A param that is a choice: a segmented control for up to 4 short options, a dropdown otherwise.
import { useRef } from "react";
import { cn } from "@/lib/utils";
import type { Param } from "./contract";
import { paramLabel, paramOptions } from "./options";

export function OptionPicker({
  p,
  value,
  onChange,
  className,
  vertical,
}: {
  p: Param;
  value: number;
  onChange: (v: number) => void;
  className?: string;
  /** One option per row (the inspector's Layers list). */
  vertical?: boolean;
}) {
  const options = paramOptions(p) ?? [];
  const group = useRef<HTMLDivElement>(null);
  const label = paramLabel(p);
  // Long names don't fit side by side ("Heavy sp…"), so they get a dropdown too; shorter ones wrap.
  const long = options.reduce((n, o) => n + o.label.length, 0) > 40;
  if ((options.length > 4 || long) && !vertical)
    return (
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className={cn(
          "h-9 w-full rounded-control border border-line bg-surface px-2 text-sm text-ink",
          className,
        )}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    );
  const at = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const move = (step: number) => {
    const next = options[(at + step + options.length) % options.length]!;
    onChange(next.value);
    requestAnimationFrame(() =>
      group.current?.querySelector<HTMLButtonElement>(`[data-value="${next.value}"]`)?.focus(),
    );
  };
  return (
    <div
      ref={group}
      role="radiogroup"
      aria-label={label}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" || e.key === "ArrowDown") {
          e.preventDefault();
          e.stopPropagation();
          move(1);
        } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
          e.preventDefault();
          e.stopPropagation();
          move(-1);
        }
      }}
      className={cn(
        vertical ? "flex flex-col gap-0.5" : "grid rounded-control border border-line bg-surface p-0.5",
        className,
      )}
      style={vertical ? undefined : { gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          // biome-ignore lint/a11y/useSemanticElements: a styled radio group with roving focus
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            data-value={o.value}
            tabIndex={on ? 0 : -1}
            title={o.label}
            onClick={() => onChange(o.value)}
            className={cn(
              "min-h-8 rounded-[5px] px-2 py-1 text-[13px] leading-tight break-words",
              vertical && "min-h-9 px-2.5 py-1.5 text-left text-sm",
              on ? "bg-accent text-accent-ink" : "text-ink-muted hover:bg-ink/6 hover:text-ink",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
