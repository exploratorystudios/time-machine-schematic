import { colorsFor } from "@/symbols/colors";
import { GREY, type SymbolId } from "@/symbols/contract";
import type { PlotSpec, Series } from "./contract";
import { type AxisKey, computeExtent, type Extent, resolveSeries, type Scales, withAxisRange } from "./data";
import { axisTitle } from "./scale";
import { seriesColors } from "./style";

/** Everything a view needs to draw a spec at given params, time, scales and visibility. */
export interface PlotModel {
  spec: PlotSpec;
  series: Series[];
  symbolColors: Record<SymbolId, string>;
  seriesColor: string[];
  axisColor: Partial<Record<AxisKey, string>>;
  titles: Partial<Record<AxisKey, string>>;
  scales: Scales;
  extent: Extent;
}

export function plotModel(
  given: PlotSpec,
  opts: {
    params?: Record<string, number>;
    t?: number;
    scales?: Scales;
    hidden?: Set<number>;
    symbolColors?: Record<SymbolId, string>;
    series?: Series[];
  } = {},
): PlotModel {
  // Ranges that follow params or time are evaluated here, so 2D, 3D and exports all see them.
  const spec = withAxisRange(given, opts.params, opts.t ?? 0);
  const series = opts.series ?? resolveSeries(spec, opts.params ?? {}, opts.t ?? 0);
  const symbolColors = opts.symbolColors ?? colorsFor(spec);
  const scales: Scales = {
    x: opts.scales?.x ?? spec.axes.x.scale,
    y: opts.scales?.y ?? spec.axes.y.scale,
    z: opts.scales?.z ?? spec.axes.z?.scale,
  };
  const hidden = opts.hidden;
  const axisColor: Partial<Record<AxisKey, string>> = {};
  const titles: Partial<Record<AxisKey, string>> = {};
  for (const k of ["x", "y", "z"] as AxisKey[]) {
    const a = spec.axes[k];
    if (!a) continue;
    titles[k] = axisTitle(a);
    if (a.sym) axisColor[k] = symbolColors[a.sym] ?? GREY;
  }
  return {
    spec,
    series,
    symbolColors,
    seriesColor: seriesColors(series, symbolColors),
    axisColor,
    titles,
    scales,
    extent: computeExtent(spec, series, scales, hidden ? (i) => !hidden.has(i) : undefined),
  };
}
