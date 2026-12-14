import { BAD, GREY, PALETTE, type SymbolId } from "@/symbols/contract";
import type { Series } from "./contract";

/**
 * Each series' color: its symbol's key color; series with no symbol take palette colors no
 * symbol on this plot uses (gray once those run out); a `bad` hline is BAD, other hlines gray.
 */
export function seriesColors(series: Series[], colors: Record<SymbolId, string>): string[] {
  const taken = new Set(series.map((s) => ("sym" in s && s.sym ? colors[s.sym] : undefined)).filter(Boolean));
  const spare = PALETTE.filter((c) => !taken.has(c));
  let k = 0;
  return series.map((s) => {
    if (s.kind === "hline") return s.bad ? BAD : GREY;
    if ("color" in s && s.color) return s.color;
    if (s.sym && colors[s.sym]) return colors[s.sym]!;
    // Grids draw with their colormap; the color only tints their chip, so don't spend a spare one.
    if (isGrid(s)) return GREY;
    return spare[k++] ?? GREY;
  });
}

export const isGrid = (s: Series): s is Extract<Series, { kind: "surface" | "heatmap" }> =>
  s.kind === "surface" || s.kind === "heatmap";
