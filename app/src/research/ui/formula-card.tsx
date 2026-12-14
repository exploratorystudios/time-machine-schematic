import { Tex } from "@/symbols";
import type { Formula } from "@/symbols/contract";
import { symbolColors } from "../registry";
import { SourceLink } from "./source-link";

export function FormulaCard({ formula }: { formula: Formula }) {
  return (
    <div className="rounded-lg border border-line bg-surface-sunken/40 px-4 py-3" data-formula={formula.id}>
      <div className="mb-1 flex flex-wrap items-baseline gap-x-3 text-xs">
        <span className="font-semibold text-ink">{formula.title}</span>
        <SourceLink source={formula.source} className="ml-auto" />
      </div>
      <div className="overflow-x-auto py-1 text-base">
        <Tex tex={formula.tex} colors={symbolColors} block />
      </div>
      {formula.note && <p className="mt-1 text-xs text-ink-muted">{formula.note}</p>}
    </div>
  );
}
