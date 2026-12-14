import { useMemo } from "react";
import type { PlotSpec } from "@/plot/contract";
import { assignColors, type Formula, type SymbolDef, type SymbolId } from "./contract";
import { symIds } from "./sym";
import { codeSymbolLines } from "./tokenize";

export interface SymbolSource {
  symbols?: SymbolDef[];
  formulas?: Formula[];
  /** Code shown next to the math: symbols sharing a line meet. */
  code?: string;
  /** Plot specs drawn alongside: everything one plot draws meets. */
  plots?: Pick<PlotSpec, "axes" | "series" | "params">[];
}

type Input = PlotSpec | Formula[] | SymbolSource | undefined | null;

function isSpec(x: Input): x is PlotSpec {
  return !!x && !Array.isArray(x) && "series" in x && "axes" in x;
}

/** The symbols one plot meets: axis syms, series syms and slider syms. */
export function plotGroup(spec: Pick<PlotSpec, "axes" | "series" | "params">): SymbolId[] {
  const s = new Set<SymbolId>();
  for (const a of [spec.axes.x, spec.axes.y, spec.axes.z]) if (a?.sym) s.add(a.sym);
  for (const se of spec.series) if ("sym" in se && se.sym) s.add(se.sym);
  for (const p of spec.params ?? []) if (p.sym) s.add(p.sym);
  return [...s];
}

export function normalizeSource(input: Input): SymbolSource {
  if (!input) return {};
  if (Array.isArray(input)) return { formulas: input };
  if (isSpec(input)) return { symbols: input.symbols, formulas: input.formulas, plots: [input] };
  return input;
}

/** Importance order and meet-groups for a source, ready for assignColors. */
export function symbolGroups(src: SymbolSource): { order: SymbolId[]; groups: SymbolId[][] } {
  const order: SymbolId[] = (src.symbols ?? []).map((s) => s.id);
  const groups: SymbolId[][] = [];
  for (const f of src.formulas ?? []) {
    const g = [...new Set([...f.symbols, ...symIds(f.tex)])];
    groups.push(g);
    for (const id of g) if (!order.includes(id)) order.push(id);
  }
  for (const p of src.plots ?? []) groups.push(plotGroup(p));
  if (src.code && src.symbols) groups.push(...codeSymbolLines(src.code, src.symbols));
  return { order, groups };
}

export function colorsFor(input: Input): Record<SymbolId, string> {
  const { order, groups } = symbolGroups(normalizeSource(input));
  return assignColors(order, groups);
}

/** Symbol colors for a spec, a list of formulas, or a card's symbols + formulas + code + plots. */
export function useSymbolColors(input: Input): Record<SymbolId, string> {
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed on content, not identity
  return useMemo(() => colorsFor(input), [sourceKey(input)]);
}

function sourceKey(input: Input): string {
  const s = normalizeSource(input);
  return JSON.stringify([
    s.symbols?.map((x) => x.id),
    s.formulas?.map((f) => [f.symbols, f.tex]),
    s.code,
    s.plots?.map(plotGroup),
  ]);
}
