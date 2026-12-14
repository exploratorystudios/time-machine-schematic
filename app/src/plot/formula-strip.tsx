// The plot's formula, rendered right above the canvas on every plot, with a minimize button that
// is remembered. Without a formula it shows the call that computes the plot.
import { useState } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { ChevronDown, ChevronRight } from "@/components/icons";
import { cn } from "@/lib/utils";
import { plotDefById } from "@/research/plots";
import { formulaById, symbolColors as registryColors } from "@/research/registry";
import type { Formula, SymbolId } from "@/symbols/contract";
import { Tex } from "@/symbols/tex";
import type { PlotSpec } from "./contract";

export const useFormulaStrip = create<{ open: boolean; toggle: () => void }>()(
  persist((set) => ({ open: true, toggle: () => set((s) => ({ open: !s.open })) }), {
    name: "tm-plot-formula-strip",
    version: 1,
  }),
);

/** The formulas a plot shows: its own, else its research def's; and the def's call line. */
export function plotFormulas(spec: Pick<PlotSpec, "id" | "formulas">): {
  formulas: Formula[];
  calls?: string;
} {
  const def = plotDefById.get(spec.id);
  const own = spec.formulas?.length
    ? spec.formulas
    : (def?.formulas ?? []).map((f) => formulaById.get(f)).filter((f): f is Formula => !!f);
  return { formulas: own, calls: def?.calls };
}

export function FormulaStrip({
  spec,
  colors,
}: {
  spec: Pick<PlotSpec, "id" | "formulas">;
  colors: Record<SymbolId, string>;
}) {
  const formulaOpen = useFormulaStrip((s) => s.open);
  const formulaToggle = useFormulaStrip((s) => s.toggle);
  // A raw call can run to seven lines; it opens as two, with the rest one click away.
  const [full, setFull] = useState(false);
  // With no formula, the strip is only provenance (which of his functions ran): closed until asked for.
  const [callsOpen, setCallsOpen] = useState(false);
  const { formulas, calls } = plotFormulas(spec);
  const open = formulas.length ? formulaOpen : callsOpen;
  const toggle = formulas.length ? formulaToggle : () => setCallsOpen((o) => !o);
  if (!formulas.length && !calls) return null;
  const all = { ...registryColors, ...colors };
  return (
    <div
      className="flex shrink-0 items-start gap-1.5 border-b border-line bg-surface/40 px-1.5 py-1.5"
      data-formula-strip
    >
      <button
        type="button"
        onClick={toggle}
        title={open ? "Hide the formula" : "Show the formula"}
        aria-label={open ? "Hide the formula" : "Show the formula"}
        aria-expanded={open}
        className="grid size-7 shrink-0 place-items-center rounded-control text-ink-muted hover:bg-ink/10 hover:text-ink [&_svg]:size-4"
      >
        {open ? <ChevronDown /> : <ChevronRight />}
      </button>
      {!open ? (
        <button type="button" onClick={toggle} className="py-1 text-xs text-ink-muted hover:text-ink">
          {formulas.length ? `Formula${formulas.length > 1 ? `s (${formulas.length})` : ""}` : "Computed by"}
        </button>
      ) : formulas.length ? (
        <div className="flex max-h-28 min-w-0 flex-1 flex-wrap items-baseline gap-x-5 gap-y-1 overflow-auto text-sm">
          {formulas.map((f) => (
            <span
              key={f.id}
              className="flex min-w-0 items-baseline gap-2"
              title={f.title}
              data-formula={f.id}
            >
              <span className="shrink-0 text-[10px] text-ink-muted">{f.title}</span>
              <Tex tex={f.tex} colors={all} />
            </span>
          ))}
        </div>
      ) : (
        <div className="flex min-w-0 flex-1 items-start gap-2 py-1">
          <span
            className={cn(
              "min-w-0 flex-1 font-mono text-[11px] leading-relaxed break-words text-ink-muted",
              !full && "line-clamp-2",
            )}
            title={full ? undefined : calls}
            data-call={full ? "full" : "short"}
          >
            Computed by {calls}
          </span>
          <button
            type="button"
            onClick={() => setFull((f) => !f)}
            aria-expanded={full}
            className="shrink-0 rounded-control px-2 py-0.5 text-xs whitespace-nowrap text-accent hover:bg-accent/10"
          >
            {full ? "Show less" : "Show full call"}
          </button>
        </div>
      )}
    </div>
  );
}
