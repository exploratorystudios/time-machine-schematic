// Per-plot graph settings the user picks (axis ranges, color range, smoothing, speed, colormap),
// kept across sessions by spec id, plus the live play state shared by a plot and its inspector.
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { PlotSpec, Series } from "./contract";
import type { AxisKey } from "./data";
import { isGrid } from "./style";

export type Range = [number, number];

export interface PlotPrefs {
  range?: Partial<Record<AxisKey, Range>>;
  /** Colormap value range for grids and per-point colors. */
  cRange?: Range;
  /** Interpolate heatmaps between samples. */
  smooth?: boolean;
  speed?: number;
  colormap?: string;
}

const NONE: PlotPrefs = {};

export const usePlotPrefsStore = create<{
  byId: Record<string, PlotPrefs>;
  patch: (id: string, p: Partial<PlotPrefs>) => void;
}>()(
  persist(
    (set) => ({
      byId: {},
      patch: (id, p) =>
        set((s) => {
          const next: PlotPrefs = { ...s.byId[id], ...p };
          for (const k of Object.keys(next) as (keyof PlotPrefs)[]) if (next[k] === undefined) delete next[k];
          return { byId: { ...s.byId, [id]: next } };
        }),
    }),
    { name: "tm-plot-prefs", version: 1 },
  ),
);

export function usePlotPrefs(id: string) {
  const prefs = usePlotPrefsStore((s) => s.byId[id]) ?? NONE;
  const patch = (p: Partial<PlotPrefs>) => usePlotPrefsStore.getState().patch(id, p);
  return { prefs, patch };
}

/** Whether each plot is playing; not persisted. The plot and its inspector both read and set it. */
export const usePlaying = create<{ on: Record<string, boolean>; set: (id: string, v: boolean) => void }>(
  (set) => ({ on: {}, set: (id, v) => set((s) => ({ on: { ...s.on, [id]: v } })) }),
);

const steppers = new Map<string, (frames: number) => void>();
/** A mounted plot registers how to step its clock; the inspector's step buttons call it. */
export function registerStepper(id: string, f: (frames: number) => void) {
  steppers.set(id, f);
  return () => {
    if (steppers.get(id) === f) steppers.delete(id);
  };
}
export const stepPlot = (id: string, frames: number) => steppers.get(id)?.(frames);

const okRange = (r?: Range): r is Range =>
  !!r && Number.isFinite(r[0]) && Number.isFinite(r[1]) && r[0] !== r[1];

/** The spec with the user's axis ranges written in; they also win over `axisRange`. */
export function withUserRanges(spec: PlotSpec, range?: PlotPrefs["range"]): PlotSpec {
  const keys = (Object.keys(range ?? {}) as AxisKey[]).filter((k) => okRange(range?.[k]) && spec.axes[k]);
  if (!keys.length) return spec;
  const axes = { ...spec.axes };
  for (const k of keys) {
    const [a, b] = range![k]!;
    axes[k] = { ...axes[k]!, range: [Math.min(a, b), Math.max(a, b)] };
  }
  const own = spec.axisRange;
  return {
    ...spec,
    axes,
    axisRange:
      own &&
      ((p, t) => {
        const r = { ...own(p, t) };
        for (const k of keys) delete r[k];
        return r;
      }),
  };
}

/** Series with the user's colormap and color range applied. */
export function withColorPrefs(series: Series[], colormap?: string, cRange?: Range): Series[] {
  if (!colormap && !okRange(cRange)) return series;
  return series.map((s) => {
    if (isGrid(s))
      return { ...s, ...(colormap ? { colormap } : {}), ...(okRange(cRange) ? { range: cRange } : {}) };
    if (
      (s.kind === "line" || s.kind === "points" || s.kind === "vectors") &&
      ("c" in s ? s.c : s.kind === "vectors")
    )
      return { ...s, ...(colormap ? { colormap } : {}), ...(okRange(cRange) ? { cRange } : {}) };
    return s;
  });
}
