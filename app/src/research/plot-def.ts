// The shape of a research plot and the helpers its factories share. Every factory only calls
// Austin's functions through `get`; sampling density, camera and colors are the only choices here.
import type { Param, PlotSpec, Series } from "@/plot/contract";
import type { SourceRef } from "@/symbols/contract";

/** Reads one of his globals: research() in the app, the node vm in tests. */
export type LabGetter = <T = unknown>(name: string) => T;

// biome-ignore lint/suspicious/noExplicitAny: his globals are untyped classic-script objects
export type Any = any;

/** Evaluates an expression in one of his pages' global scope (see PlotDef.pages). */
export type PageEval = <T = Any>(expr: string) => T;

export interface PlotDef {
  id: string;
  title: string;
  topics: string[];
  source: SourceRef;
  /** Austin's functions called, as written, for the provenance line under the plot. */
  calls: string;
  formulas?: string[];
  params?: Param[];
  /** Heavy factories (crystal solves) are drawn once on demand instead of live. */
  heavy?: boolean;
  /** Kept so old links resolve, but left out of the library and topic decks (folded into another plot). */
  unlisted?: boolean;
  /**
   * His solve takes this many seconds on one thread (measured in node). Such plots are drawn on
   * click like other heavy ones, and the test suite only builds them when TM_SLOW=1.
   */
  slowSeconds?: number;
  axes: PlotSpec["axes"];
  dims?: 2 | 3;
  note?: string;
  /** `p` holds the slider values, keyed by Param.id (always filled from the defaults). */
  /** `t` is the animation clock in seconds (0 for a still). */
  series: (get: LabGetter, p: Any, t: number) => Series[];
  /** Plays on its own: `series` is called again each frame with the clock. */
  animate?: boolean;
  /** Axis ranges that follow the sliders or the clock, as his own scrolling windows do (PlotSpec.axisRange). */
  axisRange?: PlotSpec["axisRange"];
  /** "equal": one metre is the same length on both axes, as his canvases draw it (PlotSpec.aspect). */
  aspect?: PlotSpec["aspect"];
  /** Extra classic scripts (beyond the lab set) the factory reads, e.g. assets/sim/lattice-data.js. */
  extraScripts?: string[];
  /**
   * His archive HTML pages (path from the repo root) whose own inline functions the factory calls.
   * Each is run unmodified (a hidden iframe in the app, jsdom in tests) and read through
   * `get<PageEval>("page:<path>")`, which evaluates an expression in that page's global scope.
   */
  pages?: string[];
  /**
   * His result files (JSON/CSV, path from the repo root) the factory reads: fetched before the
   * build and handed over verbatim as text by `get<string>("data:<path>")`.
   */
  data?: string[];
  /**
   * Private top-level functions of lab/viewer.js the factory calls, run as he wrote them (see
   * his-source.ts): `get<Function>("his:<name>")`.
   */
  his?: string[];
}

export const lin = (a: number, b: number, n: number) =>
  Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
export const log = (a: number, b: number, n: number) =>
  lin(Math.log10(a), Math.log10(b), n).map((e) => 10 ** e);

/** Calls `f` on each x and keeps only finite results (his functions return null where undefined). */
export function line(
  label: string,
  xs: number[],
  f: (x: number) => number | null | undefined,
  extra: Partial<Series> = {},
): Series {
  const x: number[] = [];
  const y: number[] = [];
  for (const v of xs) {
    const r = f(v);
    if (typeof r === "number" && Number.isFinite(r)) {
      x.push(v);
      y.push(r);
    }
  }
  return { kind: "line", label, x, y, ...extra } as Series;
}

/** One result per (reader, key): his heavier setups are built once, not once per frame. */
const memos = new WeakMap<LabGetter, Map<string, unknown>>();
export function memo<T>(get: LabGetter, key: string, make: () => T): T {
  let m = memos.get(get);
  if (!m) {
    m = new Map();
    memos.set(get, m);
  }
  if (!m.has(key)) m.set(key, make());
  return m.get(key) as T;
}

/** Like memo, but each slot keeps only its latest key: for values that follow the animation clock. */
const lasts = new WeakMap<LabGetter, Map<string, { key: string; value: unknown }>>();
export function memoLast<T>(get: LabGetter, slot: string, key: string, make: () => T): T {
  let m = lasts.get(get);
  if (!m) {
    m = new Map();
    lasts.set(get, m);
  }
  const hit = m.get(slot);
  if (hit && hit.key === key) return hit.value as T;
  const value = make();
  m.set(slot, { key, value });
  return value;
}

/**
 * The one resolution control every sampled plot shares. Add RESOLUTION to a def's params and size
 * its grids and curves with `detailed(p, n)`: at whole multiples his own sample points stay in the
 * set, with more of his function evaluated between them.
 */
export const RESOLUTION: Param = {
  id: "detail",
  label: "Resolution",
  min: 0.5,
  max: 8,
  value: 1,
  options: [
    { value: 0.5, label: "½×" },
    { value: 1, label: "1× (his)" },
    { value: 2, label: "2×" },
    { value: 4, label: "4×" },
    { value: 8, label: "8×" },
  ],
};
export const detailed = (p: Record<string, number>, n: number) =>
  Math.max(2, Math.round((n - 1) * (p.detail ?? 1)) + 1);

/** A regular nx×ny grid of f(x, y), row-major with x fastest (the engine's surface/heatmap layout). */
export function grid(
  x: [number, number],
  y: [number, number],
  nx: number,
  ny: number,
  f: (x: number, y: number) => number | null | undefined,
): Float32Array {
  const out = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const v = f(x[0] + ((x[1] - x[0]) * i) / (nx - 1), y[0] + ((y[1] - y[0]) * j) / (ny - 1));
      out[j * nx + i] = typeof v === "number" ? v : Number.NaN;
    }
  return out;
}
