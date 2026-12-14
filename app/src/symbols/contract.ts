// One symbol key for the whole app: the color a variable has in a formula is the color it has in
// the variable key, in the code view and in every plot series that draws it (the widget-code-to-math
// scheme). Colors are a map coloring: symbols that meet in one formula, one plot, one code line, or
// sit on neighbouring key rows never share a color; symbols that never meet may reuse one.

/** Importance order: the first two are the most distinct pair (teal, coral). Red is not here: it is BAD. */
export const PALETTE = [
  "#1D9E75",
  "#D85A30",
  "#378ADD",
  "#D4537E",
  "#BA7517",
  "#639922",
  "#7F77DD",
  "#A945C2",
] as const;
export const GREY = "#888780"; // operators (+ − = ≤ min Σ), unassigned symbols
export const BAD = "#E24B4A"; // overflow, instability, out of range: never a symbol's meaning

export type SymbolId = string;

export interface SourceRef {
  /** Path relative to the repo root, e.g. "lab/temporal-sources.js". */
  file: string;
  lines?: [number, number];
}

export interface SymbolDef {
  id: SymbolId;
  /** KaTeX for the bare symbol, e.g. "\\mu_0" or "B_i". */
  tex: string;
  meaning: string;
  unit?: string;
  /** Exact code spellings that are this symbol, colored in place in code views. */
  code?: string[];
  source?: SourceRef;
}

export interface Formula {
  id: string;
  title: string;
  /** KaTeX where every symbol occurrence is wrapped \sym{<SymbolId>}{<tex>}. */
  tex: string;
  symbols: SymbolId[];
  source: SourceRef;
  /**
   * "austin" = transcribed verbatim from his files; "agent" = created by the math agent; "user" =
   * typed into the Plot workspace's formula bar. Never mixed.
   */
  origin: "austin" | "agent" | "user";
  note?: string;
}

/**
 * Greedy map coloring in importance order (`order`). `groups` are sets of symbols that meet (a
 * formula, a plot, a code line). Neighbouring entries of `order` meet too (they are adjacent key
 * rows) unless `neighbours: false`. Among free colors the least used wins (ties: palette order), so
 * symbols that never meet still spread over the palette; with no free color the least-conflicting
 * one is reused. Ids in groups but not in `order` are colored after it.
 */
export function assignColors(
  order: SymbolId[],
  groups: SymbolId[][],
  opts: { neighbours?: boolean } = {},
): Record<SymbolId, string> {
  const ids = [...new Set([...order, ...groups.flat()])];
  const meets = new Map<SymbolId, Set<SymbolId>>(ids.map((s) => [s, new Set()]));
  const link = (a: SymbolId, b: SymbolId) => {
    if (a === b) return;
    meets.get(a)?.add(b);
    meets.get(b)?.add(a);
  };
  for (const g of groups) for (const a of g) for (const b of g) link(a, b);
  if (opts.neighbours !== false) for (let i = 0; i + 1 < order.length; i++) link(order[i]!, order[i + 1]!);

  const out = new Map<SymbolId, number>();
  const tally = PALETTE.map(() => 0);
  for (const s of ids) {
    const used = [...(meets.get(s) ?? [])].map((n) => out.get(n)).filter((c) => c !== undefined);
    const free = PALETTE.map((_, q) => q).filter((q) => !used.includes(q));
    let pick: number;
    if (free.length) pick = free.reduce((a, q) => (tally[q]! < tally[a]! ? q : a));
    else {
      const cnt = PALETTE.map((_, q) => used.filter((u) => u === q).length);
      pick = cnt.indexOf(Math.min(...cnt));
    }
    out.set(s, pick);
    tally[pick]!++;
  }
  return Object.fromEntries([...out].map(([k, v]) => [k, PALETTE[v] ?? GREY]));
}
