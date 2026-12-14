// The engineer's reading of a plot: which clock quantity it shows (steady slowing D or wave swing δD),
// whether its numbers are derived or rest on temporal charge, and its key number. See ../engineering.ts.
import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { PART_EXTRA } from "@/machine/parts";
import { useParts } from "@/machine/toolkit";
import { BASIS, type Basis, type Card, QUANTITY, type Quantity } from "../engineering";

const TAG =
  "inline-flex shrink-0 items-center rounded-full px-1.5 py-px text-[10px] font-medium ring-1 ring-inset";

export function QuantityTag({ q, className }: { q: Quantity; className?: string }) {
  const t = QUANTITY[q];
  return (
    <span className={cn(TAG, t.tone, className)} title={t.meaning}>
      {t.label}
    </span>
  );
}

export function BasisTag({ basis, className }: { basis: Basis; className?: string }) {
  const t = BASIS[basis];
  return (
    <span className={cn(TAG, t.tone, className)} title={t.meaning}>
      {t.label}
    </span>
  );
}

/** The machine part a plot belongs to, from the Machine pages' plot lists. */
const partOf = (() => {
  const m = new Map<string, string>();
  for (const [part, x] of Object.entries(PART_EXTRA))
    for (const p of x.plots) if (!m.has(p.id)) m.set(p.id, part);
  return (id: string) => m.get(id);
})();

/** The top of "About this plot": what a temporal engineer needs first. */
export function EngineeringCard({ id, card }: { id: string; card: Card }) {
  const head = "text-[11px] font-semibold uppercase tracking-wider text-ink-muted";
  const part = partOf(id);
  const { parts } = useParts();
  const name = parts.find((p) => p.id === part)?.name;
  return (
    <div className="flex flex-col gap-2.5" data-engineering-card>
      <div className="flex flex-wrap items-center gap-1.5">
        <QuantityTag q={card.q} />
        <BasisTag basis={card.basis} />
        {part && name && (
          <Link
            to="/machine/$part"
            params={{ part }}
            className="text-[11px] text-accent underline-offset-4 hover:underline"
          >
            Part: {name}
          </Link>
        )}
      </div>
      {card.key && <p className="text-[15px] leading-snug font-semibold text-ink">{card.key}</p>}
      <div className="flex flex-col gap-1">
        <p className={head}>What you're looking at</p>
        <p>{card.look}</p>
      </div>
      <div className="flex flex-col gap-1">
        <p className={head}>What to notice</p>
        <p>{card.notice}</p>
      </div>
    </div>
  );
}
