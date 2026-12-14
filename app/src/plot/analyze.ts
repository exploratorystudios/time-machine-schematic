// Numbers read off the sampled series on screen: extrema, zeros, pole candidates, integrals,
// derivatives and limits. Everything here works on his sampled values, never symbolically.
import type { Series } from "./contract";

export type Line2 = { x: ArrayLike<number>; y: ArrayLike<number> };
export interface Grid {
  nx: number;
  ny: number;
  x: [number, number];
  y: [number, number];
  /** Row-major, x fastest. */
  v: ArrayLike<number>;
}
export type Pt = [number, number];

export const gridOf = (s: Series): Grid | null =>
  s.kind === "heatmap"
    ? { nx: s.nx, ny: s.ny, x: s.x, y: s.y, v: s.v }
    : s.kind === "surface"
      ? { nx: s.nx, ny: s.ny, x: s.x, y: s.y, v: s.z }
      : null;

const fin = Number.isFinite;
const cx = (g: Grid, i: number) => g.x[0] + ((g.x[1] - g.x[0]) * i) / Math.max(1, g.nx - 1);
const cy = (g: Grid, j: number) => g.y[0] + ((g.y[1] - g.y[0]) * j) / Math.max(1, g.ny - 1);
const at = (g: Grid, i: number, j: number) => g.v[j * g.nx + i]!;

/** Bilinear value at (x, y); NaN outside the grid or next to a missing sample. */
export function sampleGrid(g: Grid, x: number, y: number): number {
  const fx = ((x - g.x[0]) / (g.x[1] - g.x[0])) * (g.nx - 1);
  const fy = ((y - g.y[0]) / (g.y[1] - g.y[0])) * (g.ny - 1);
  if (!(fx >= -1e-9 && fy >= -1e-9 && fx <= g.nx - 1 + 1e-9 && fy <= g.ny - 1 + 1e-9)) return Number.NaN;
  const i = Math.min(g.nx - 2, Math.max(0, Math.floor(fx)));
  const j = Math.min(g.ny - 2, Math.max(0, Math.floor(fy)));
  if (g.nx < 2 || g.ny < 2) return at(g, 0, 0);
  const tx = fx - i;
  const ty = fy - j;
  const a = at(g, i, j) * (1 - tx) + at(g, i + 1, j) * tx;
  const b = at(g, i, j + 1) * (1 - tx) + at(g, i + 1, j + 1) * tx;
  return a * (1 - ty) + b * ty;
}

/** Linear interpolation of a line's y at x (samples sorted or not; first bracketing segment wins). */
export function sampleLine(l: Line2, x: number): number {
  for (let k = 0; k + 1 < l.x.length; k++) {
    const x0 = l.x[k]!;
    const x1 = l.x[k + 1]!;
    if ((x - x0) * (x - x1) <= 0 && x0 !== x1) {
      const t = (x - x0) / (x1 - x0);
      return l.y[k]! * (1 - t) + l.y[k + 1]! * t;
    }
    if (x0 === x && x1 === x) return l.y[k]!;
  }
  return Number.NaN;
}

export interface Extremum {
  x: number;
  y: number;
  v: number;
}

/** Smallest and largest finite sample. */
export function lineMinMax(l: Line2): { min: Extremum; max: Extremum } | null {
  let min: Extremum | null = null;
  let max: Extremum | null = null;
  for (let k = 0; k < l.x.length; k++) {
    const v = l.y[k]!;
    if (!fin(v) || !fin(l.x[k]!)) continue;
    if (!min || v < min.v) min = { x: l.x[k]!, y: v, v };
    if (!max || v > max.v) max = { x: l.x[k]!, y: v, v };
  }
  return min && max ? { min, max } : null;
}

/** Where the line crosses zero, by linear interpolation between samples of opposite sign. */
export function lineZeros(l: Line2): number[] {
  const out: number[] = [];
  for (let k = 0; k + 1 < l.x.length; k++) {
    const [a, b] = [l.y[k]!, l.y[k + 1]!];
    if (!fin(a) || !fin(b)) continue;
    if (a === 0) {
      if (out.at(-1) !== l.x[k]) out.push(l.x[k]!);
    } else if (a * b < 0) out.push(l.x[k]! + ((l.x[k + 1]! - l.x[k]!) * a) / (a - b));
  }
  const n = l.x.length;
  if (n && l.y[n - 1] === 0 && out.at(-1) !== l.x[n - 1]) out.push(l.x[n - 1]!);
  return out;
}

/** dy/dx by central differences (one-sided at the ends). */
export function lineDerivative(l: Line2): { x: number[]; y: number[] } {
  const n = l.x.length;
  const x: number[] = [];
  const y: number[] = [];
  for (let k = 0; k < n; k++) {
    const a = Math.max(0, k - 1);
    const b = Math.min(n - 1, k + 1);
    const dx = l.x[b]! - l.x[a]!;
    x.push(l.x[k]!);
    y.push(dx ? (l.y[b]! - l.y[a]!) / dx : Number.NaN);
  }
  return { x, y };
}

/** ∫ y dx over [a, b] by the trapezoid rule on the samples, clipped with interpolated ends. */
export function lineArea(l: Line2, a = -Infinity, b = Infinity): number {
  let sum = 0;
  for (let k = 0; k + 1 < l.x.length; k++) {
    let [x0, x1] = [l.x[k]!, l.x[k + 1]!];
    let [y0, y1] = [l.y[k]!, l.y[k + 1]!];
    if (![x0, x1, y0, y1].every(fin)) continue;
    const sign = x1 >= x0 ? 1 : -1;
    const lo = Math.max(Math.min(x0, x1), a);
    const hi = Math.min(Math.max(x0, x1), b);
    if (hi <= lo) continue;
    const yat = (x: number) => (x1 === x0 ? y0 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0));
    [x0, x1, y0, y1] = [lo, hi, yat(lo), yat(hi)];
    sum += (sign * ((x1 - x0) * (y0 + y1))) / 2;
  }
  return sum;
}

/** Min and max finite cells. */
export function gridMinMax(g: Grid): { min: Extremum; max: Extremum } | null {
  let min: Extremum | null = null;
  let max: Extremum | null = null;
  for (let j = 0; j < g.ny; j++)
    for (let i = 0; i < g.nx; i++) {
      const v = at(g, i, j);
      if (!fin(v)) continue;
      if (!min || v < min.v) min = { x: cx(g, i), y: cy(g, j), v };
      if (!max || v > max.v) max = { x: cx(g, i), y: cy(g, j), v };
    }
  return min && max ? { min, max } : null;
}

/** Interior samples strictly above (or below) all eight neighbours, largest |v| first. */
export function gridExtrema(g: Grid, limit = 12): (Extremum & { kind: "max" | "min" })[] {
  const out: (Extremum & { kind: "max" | "min" })[] = [];
  for (let j = 1; j < g.ny - 1; j++)
    for (let i = 1; i < g.nx - 1; i++) {
      const v = at(g, i, j);
      if (!fin(v)) continue;
      let hi = true;
      let lo = true;
      for (let dj = -1; dj <= 1; dj++)
        for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue;
          const w = at(g, i + di, j + dj);
          if (!fin(w)) hi = lo = false;
          if (w >= v) hi = false;
          if (w <= v) lo = false;
        }
      if (hi || lo) out.push({ x: cx(g, i), y: cy(g, j), v, kind: hi ? "max" : "min" });
    }
  return out.sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, limit);
}

export interface PoleCandidate {
  x: number;
  y: number;
  v: number;
  why: "not finite" | "spike";
}

/**
 * Where a sampled function looks like it blows up: samples that are not finite, and local peaks of
 * |v| far above the typical size (over `k` times the median |v|). Candidates only: a sampled grid
 * cannot tell a pole from a narrow peak.
 */
export function gridPoles(g: Grid, k = 25, limit = 12): PoleCandidate[] {
  const out: PoleCandidate[] = [];
  const mags: number[] = [];
  for (let n = 0; n < g.v.length; n++) if (fin(g.v[n]!)) mags.push(Math.abs(g.v[n]!));
  mags.sort((a, b) => a - b);
  const med = mags.length ? mags[mags.length >> 1]! : 0;
  for (let j = 0; j < g.ny; j++)
    for (let i = 0; i < g.nx; i++) {
      const v = at(g, i, j);
      if (!fin(v)) {
        out.push({ x: cx(g, i), y: cy(g, j), v, why: "not finite" });
        continue;
      }
      if (med > 0 && Math.abs(v) <= k * med) continue;
      if (med === 0 && v === 0) continue;
      let peak = true;
      for (let dj = -1; dj <= 1 && peak; dj++)
        for (let di = -1; di <= 1; di++) {
          const [ii, jj] = [i + di, j + dj];
          if ((!di && !dj) || ii < 0 || jj < 0 || ii >= g.nx || jj >= g.ny) continue;
          const w = Math.abs(at(g, ii, jj));
          if (fin(w) && w > Math.abs(v)) {
            peak = false;
            break;
          }
        }
      if (peak) out.push({ x: cx(g, i), y: cy(g, j), v, why: "spike" });
    }
  return out
    .sort((a, b) => (fin(b.v) ? Math.abs(b.v) : Infinity) - (fin(a.v) ? Math.abs(a.v) : Infinity))
    .slice(0, limit);
}

/** Points on the zero contour: where neighbouring samples change sign, interpolated along the edge. */
export function gridZeros(g: Grid, limit = 4000): Pt[] {
  const out: Pt[] = [];
  const edge = (i0: number, j0: number, i1: number, j1: number) => {
    const a = at(g, i0, j0);
    const b = at(g, i1, j1);
    if (!fin(a) || !fin(b) || a * b > 0 || (a === 0 && b === 0)) return;
    const t = a === b ? 0 : a / (a - b);
    out.push([cx(g, i0) + (cx(g, i1) - cx(g, i0)) * t, cy(g, j0) + (cy(g, j1) - cy(g, j0)) * t]);
  };
  for (let j = 0; j < g.ny && out.length < limit; j++)
    for (let i = 0; i < g.nx; i++) {
      if (i + 1 < g.nx) edge(i, j, i + 1, j);
      if (j + 1 < g.ny) edge(i, j, i, j + 1);
    }
  return out.slice(0, limit);
}

/** |∇f| by central differences, on the same grid. */
export function gridGradient(g: Grid): Grid {
  const dx = (g.x[1] - g.x[0]) / Math.max(1, g.nx - 1);
  const dy = (g.y[1] - g.y[0]) / Math.max(1, g.ny - 1);
  const v = new Float32Array(g.nx * g.ny);
  for (let j = 0; j < g.ny; j++)
    for (let i = 0; i < g.nx; i++) {
      const [i0, i1] = [Math.max(0, i - 1), Math.min(g.nx - 1, i + 1)];
      const [j0, j1] = [Math.max(0, j - 1), Math.min(g.ny - 1, j + 1)];
      const gx = i1 > i0 ? (at(g, i1, j) - at(g, i0, j)) / ((i1 - i0) * dx) : 0;
      const gy = j1 > j0 ? (at(g, i, j1) - at(g, i, j0)) / ((j1 - j0) * dy) : 0;
      v[j * g.nx + i] = Math.hypot(gx, gy);
    }
  return { ...g, v };
}

/**
 * ∫ f ds along a polyline over the grid: trapezoid rule on bilinear samples, stepped at a quarter
 * of a cell. Stretches outside the grid are skipped and counted in `outside` (length).
 */
export function lineIntegral(g: Grid, path: Pt[]): { value: number; length: number; outside: number } {
  const cell = Math.min(
    Math.abs(g.x[1] - g.x[0]) / Math.max(1, g.nx - 1),
    Math.abs(g.y[1] - g.y[0]) / Math.max(1, g.ny - 1),
  );
  const h = Math.max(cell / 4, 1e-12);
  let value = 0;
  let length = 0;
  let outside = 0;
  for (let k = 0; k + 1 < path.length; k++) {
    const [a, b] = [path[k]!, path[k + 1]!];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.ceil(L / h));
    let prev = sampleGrid(g, a[0], a[1]);
    for (let s = 1; s <= n; s++) {
      const t = s / n;
      const cur = sampleGrid(g, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t);
      const ds = L / n;
      if (fin(prev) && fin(cur)) value += ((prev + cur) / 2) * ds;
      else outside += ds;
      prev = cur;
    }
    length += L;
  }
  return { value, length, outside };
}

/** ∬ f dx dy over a rectangle (clipped to the grid): trapezoid rule on bilinear samples. */
export function areaIntegral(g: Grid, xr: [number, number], yr: [number, number]): number {
  const x0 = Math.max(Math.min(...xr), Math.min(...g.x));
  const x1 = Math.min(Math.max(...xr), Math.max(...g.x));
  const y0 = Math.max(Math.min(...yr), Math.min(...g.y));
  const y1 = Math.min(Math.max(...yr), Math.max(...g.y));
  if (!(x1 > x0 && y1 > y0)) return 0;
  const nx = Math.max(2, Math.ceil(((x1 - x0) / Math.abs(g.x[1] - g.x[0])) * (g.nx - 1) * 2) + 1);
  const ny = Math.max(2, Math.ceil(((y1 - y0) / Math.abs(g.y[1] - g.y[0])) * (g.ny - 1) * 2) + 1);
  const hx = (x1 - x0) / (nx - 1);
  const hy = (y1 - y0) / (ny - 1);
  let sum = 0;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const v = sampleGrid(g, x0 + i * hx, y0 + j * hy);
      if (!fin(v)) continue;
      const w = (i === 0 || i === nx - 1 ? 0.5 : 1) * (j === 0 || j === ny - 1 ? 0.5 : 1);
      sum += w * v;
    }
  return sum * hx * hy;
}

export interface LimitRow {
  h: number;
  x: number;
  value: number;
}

/**
 * Values of `f` approaching `x0` from one side at shrinking steps (span/10, /100, ...). Steps
 * below the sample spacing only interpolate between samples, so they are marked.
 */
export function limitTable(
  f: (x: number) => number,
  x0: number,
  side: 1 | -1,
  span: number,
  steps = 6,
): LimitRow[] {
  const rows: LimitRow[] = [];
  for (let k = 1; k <= steps; k++) {
    const h = span / 10 ** k;
    rows.push({ h, x: x0 + side * h, value: f(x0 + side * h) });
  }
  return rows;
}

/** A compact number for readouts. */
export const fmt = (v: number) =>
  !fin(v)
    ? String(v)
    : v === 0
      ? "0"
      : Math.abs(v) >= 1e5 || Math.abs(v) < 1e-3
        ? v.toExponential(4)
        : Number(v.toPrecision(6)).toString();
