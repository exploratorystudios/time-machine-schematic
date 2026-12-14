import type { Axis, Look, Param, PlotJSON, PlotSpec, Series } from "./contract";
import { fwd } from "./scale";

export type AxisKey = "x" | "y" | "z";
export type Extent = Record<AxisKey, [number, number]>;
export type Scales = Partial<Record<AxisKey, Axis["scale"]>>;

export function defaultParams(params: Param[] | undefined): Record<string, number> {
  return Object.fromEntries((params ?? []).map((p) => [p.id, p.value]));
}

/** The series to draw: `build(p, t)` when the spec has one, else the static list. */
export function resolveSeries(spec: PlotSpec, p: Record<string, number>, t = 0): Series[] {
  if (!spec.build) return spec.series;
  try {
    return spec.build({ ...defaultParams(spec.params), ...p }, t);
  } catch (e) {
    console.error(`plot ${spec.id}: build failed`, e);
    return spec.series;
  }
}

/** Coordinates of a series as flat lists (data units). Vectors use stride `dims`; meshes stride 3. */
export function seriesCoords(s: Series, dims: 2 | 3): { x: number[]; y: number[]; z: number[] } {
  const x: number[] = [];
  const y: number[] = [];
  const z: number[] = [];
  const push = (a: number, b: number, c = Number.NaN) => {
    x.push(a);
    y.push(b);
    z.push(c);
  };
  switch (s.kind) {
    case "line":
    case "points":
      for (let i = 0; i < s.x.length; i++) push(s.x[i]!, s.y[i]!, s.z?.[i]);
      break;
    case "surface":
    case "heatmap": {
      const v = s.kind === "surface" ? s.z : s.v;
      let lo = Number.POSITIVE_INFINITY;
      let hi = Number.NEGATIVE_INFINITY;
      for (const w of v)
        if (Number.isFinite(w)) {
          if (w < lo) lo = w;
          if (w > hi) hi = w;
        }
      push(s.x[0], s.y[0], s.kind === "surface" ? lo : Number.NaN);
      push(s.x[1], s.y[1], s.kind === "surface" ? hi : Number.NaN);
      break;
    }
    case "vectors":
      for (let i = 0; i + dims <= s.origins.length; i += dims) {
        const o = [s.origins[i]!, s.origins[i + 1]!, dims === 3 ? s.origins[i + 2]! : Number.NaN];
        const d = [s.dirs[i]!, s.dirs[i + 1]!, dims === 3 ? s.dirs[i + 2]! : 0];
        push(o[0]!, o[1]!, o[2]);
        push(o[0]! + d[0]!, o[1]! + d[1]!, o[2]! + d[2]!);
      }
      break;
    case "mesh":
      for (let i = 0; i + 3 <= s.positions.length; i += 3)
        push(s.positions[i]!, s.positions[i + 1]!, s.positions[i + 2]);
      break;
    case "hline":
      break;
  }
  return { x, y, z };
}

/** Value range of a grid series, finite values only. */
export function gridRange(v: ArrayLike<number>): [number, number] {
  let lo = Number.POSITIVE_INFINITY;
  let hi = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < v.length; i++) {
    const w = v[i]!;
    if (Number.isFinite(w)) {
      if (w < lo) lo = w;
      if (w > hi) hi = w;
    }
  }
  return lo <= hi ? [lo, hi] : [0, 1];
}

/**
 * Bounds of everything drawn, in each axis' working space (log10 on log axes). An axis `range`
 * wins. hline marks a level on the value axis: y in 2D, z in 3D.
 */
export function computeExtent(
  spec: Pick<PlotSpec, "axes" | "dims">,
  series: Series[],
  scales: Scales = {},
  visible?: (i: number) => boolean,
): Extent {
  const sc = (k: AxisKey) => scales[k] ?? spec.axes[k]?.scale;
  const acc: Record<AxisKey, [number, number]> = {
    x: [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY],
    y: [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY],
    z: [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY],
  };
  const add = (k: AxisKey, v: number) => {
    const w = fwd(v, sc(k));
    if (!Number.isFinite(w)) return;
    if (w < acc[k][0]) acc[k][0] = w;
    if (w > acc[k][1]) acc[k][1] = w;
  };
  series.forEach((s, i) => {
    if (visible && !visible(i)) return;
    if (s.kind === "hline") {
      add(spec.dims === 3 ? "z" : "y", s.y);
      return;
    }
    const c = seriesCoords(s, spec.dims);
    for (let j = 0; j < c.x.length; j++) {
      add("x", c.x[j]!);
      add("y", c.y[j]!);
      add("z", c.z[j]!);
    }
  });
  const out = {} as Extent;
  for (const k of ["x", "y", "z"] as AxisKey[]) {
    const r = spec.axes[k]?.range;
    let [lo, hi] = r ? [fwd(r[0], sc(k)), fwd(r[1], sc(k))] : acc[k];
    if (!(Number.isFinite(lo) && Number.isFinite(hi))) [lo, hi] = [0, 1];
    if (hi - lo < 1e-12) {
      const pad = Math.abs(lo) * 0.1 || 1;
      lo -= pad;
      hi += pad;
    }
    out[k] = [lo, hi];
  }
  return out;
}

/** Bakes `build` at `params` (spec defaults otherwise) into a JSON-safe plot for the store and the agent. */
const okRange = (r: unknown): r is [number, number] =>
  Array.isArray(r) && r.length === 2 && Number.isFinite(r[0]) && Number.isFinite(r[1]) && r[0] < r[1];

/**
 * The spec with `axisRange` evaluated at these params and time written into `axes.*.range`. A range
 * that comes back broken (or a throw) leaves that axis as it was.
 */
export function withAxisRange<S extends Pick<PlotSpec, "axes" | "axisRange" | "params">>(
  spec: S,
  params?: Record<string, number>,
  t = 0,
): S {
  if (!spec.axisRange) return spec;
  let r: ReturnType<NonNullable<PlotSpec["axisRange"]>>;
  try {
    r = spec.axisRange({ ...defaultParams(spec.params), ...params }, t) ?? {};
  } catch {
    return spec;
  }
  const axes = { ...spec.axes };
  for (const k of ["x", "y", "z"] as const) {
    const a = axes[k];
    if (a && okRange(r[k])) axes[k] = { ...a, range: [r[k]![0], r[k]![1]] };
  }
  return { ...spec, axes };
}

export function toPlotJSON(spec: PlotSpec, params?: Record<string, number>, t = 0, look?: Look): PlotJSON {
  const p = { ...defaultParams(spec.params), ...params };
  const { build: _build, axisRange: _range, ...rest } = withAxisRange(spec, p, t);
  return {
    ...rest,
    ...(look && spec.dims === 3 ? { look } : {}),
    series: resolveSeries(spec, p, t),
    params: spec.params?.map((q) => ({ ...q, value: p[q.id] ?? q.value })),
  };
}

const F32_KEYS: Record<string, string[]> = {
  surface: ["z"],
  heatmap: ["v"],
  vectors: ["origins", "dirs"],
  mesh: ["positions", "normals"],
};

/** Typed arrays back from plain number[] (agent JSON, a parsed file). Leaves typed arrays alone. */
export function revivePlotJSON(json: PlotJSON): PlotJSON {
  return {
    ...json,
    series: json.series.map((s) => {
      const o = { ...s } as Record<string, unknown>;
      for (const k of F32_KEYS[s.kind] ?? [])
        if (Array.isArray(o[k])) o[k] = Float32Array.from(o[k] as (number | null)[], (v) => v ?? Number.NaN);
      if (s.kind === "mesh" && Array.isArray(o.indices)) o.indices = Uint32Array.from(o.indices as number[]);
      return o as unknown as Series;
    }),
  };
}

/** PlotJSON as text: typed arrays become number[] (NaN gaps as null, revived as NaN). */
export function serializePlot(json: PlotJSON): string {
  return JSON.stringify(json, (_k, v) =>
    ArrayBuffer.isView(v) ? Array.from(v as Float32Array, (x) => (Number.isFinite(x) ? x : null)) : v,
  );
}
export function parsePlot(text: string): PlotJSON {
  return revivePlotJSON(JSON.parse(text) as PlotJSON);
}
