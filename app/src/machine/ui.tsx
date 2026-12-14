import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { PART_EXTRA, STATUS, type Status } from "./parts";
import type { ToolkitPart } from "./toolkit";

const TONE: Record<Status, string> = {
  exact: "bg-good/15 text-good",
  engineering: "bg-warn/20 text-warn",
  assumed: "bg-fuchsia-500/15 text-fuchsia-400",
};

export function StatusBadge({ status, className }: { status: Status; className?: string }) {
  return (
    <span
      title={STATUS[status].meaning}
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium",
        TONE[status],
        className,
      )}
    >
      {STATUS[status].label}
    </span>
  );
}

export function PartCard({ part }: { part: ToolkitPart }) {
  const x = PART_EXTRA[part.id];
  return (
    <Link
      to="/machine/$part"
      params={{ part: part.id }}
      className="group flex gap-3 rounded-card border border-line bg-surface-raised p-3 hover:border-accent/60"
      data-part={part.id}
    >
      <span
        className={cn(
          "mt-0.5 grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold",
          part.final
            ? "bg-good/15 text-good"
            : part.kind === "assembly"
              ? "bg-warn/15 text-warn"
              : "bg-accent/15 text-accent",
        )}
      >
        {part.step}
      </span>
      <span className="flex min-w-0 flex-col gap-1">
        <span className="font-semibold text-ink group-hover:text-accent">{part.name}</span>
        <span className="text-xs text-ink-muted">{part.line}</span>
        {x && <span className="line-clamp-2 text-xs text-ink">{x.clock}</span>}
        {x && <StatusBadge status={x.status} className="self-start" />}
      </span>
    </Link>
  );
}

/** "1 hour outside = 31 s inside" style conversions of a clock rate. */
export function clockSentence(rate: number): string {
  const inside = 3600 * rate;
  const outsideDays = 1 / rate;
  const fmt = (s: number) =>
    s >= 86400 * 365.25
      ? `${(s / (86400 * 365.25)).toPrecision(3)} years`
      : s >= 86400
        ? `${(s / 86400).toPrecision(3)} days`
        : s >= 3600
          ? `${(s / 3600).toPrecision(3)} hours`
          : s >= 60
            ? `${(s / 60).toPrecision(3)} minutes`
            : `${s.toPrecision(3)} s`;
  return `1 hour outside is ${fmt(inside)} inside; 1 day inside is ${fmt(outsideDays * 86400)} outside`;
}
