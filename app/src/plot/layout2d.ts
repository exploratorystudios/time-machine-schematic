import { GREY } from "@/symbols/contract";
import { colormapRGBA, cssColor, DIVERGING, sampleColormap } from "./colormap";
import type { PlotSpec, Scale, Series } from "./contract";
import { type AxisKey, gridRange, type Scales } from "./data";
import { type Prim, SANS } from "./draw";
import { axisTitle, type Lin, mapTo, ticks } from "./scale";
import { isGrid } from "./style";

export interface Theme {
  bg: string;
  ink: string;
  muted: string;
  grid: string;
  frame: string;
}
export const LIGHT: Theme = {
  bg: "#ffffff",
  ink: "#1f1f1e",
  muted: "#5f5e5a",
  grid: "#e6e5e0",
  frame: "#b4b2a9",
};

export interface Layout2DInput {
  spec: Pick<PlotSpec, "title" | "axes" | "dims" | "aspect">;
  series: Series[];
  seriesColor: string[];
  axisColor: Partial<Record<AxisKey, string>>;
  /** The visible window, in working space (log10 on log axes). */
  view: { x: [number, number]; y: [number, number] };
  scales: Scales;
  width: number;
  height: number;
  theme: Theme;
  hidden?: Set<number>;
  hovered?: number | null;
  title?: boolean;
  legend?: boolean;
  background?: boolean;
  font?: string;
}

export interface Layout2D {
  prims: Prim[];
  rect: { x: number; y: number; w: number; h: number };
  xm: Lin;
  ym: Lin;
}

let mctx: CanvasRenderingContext2D | null | undefined;
function textWidth(s: string, size: number, font = SANS): number {
  if (mctx === undefined)
    mctx = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null;
  if (!mctx) return s.length * size * 0.56;
  mctx.font = `${size}px ${font}`;
  return mctx.measureText(s).width;
}

function arrowHead(x0: number, y0: number, x1: number, y1: number, size: number): number[] {
  const a = Math.atan2(y1 - y0, x1 - x0);
  const s = Math.min(size, Math.hypot(x1 - x0, y1 - y0) * 0.45);
  return [
    x1,
    y1,
    x1 - s * Math.cos(a - 0.42),
    y1 - s * Math.sin(a - 0.42),
    x1 - s * Math.cos(a + 0.42),
    y1 - s * Math.sin(a + 0.42),
  ];
}

/** The largest centred box inside `r` with the window's aspect (in working space), as in labels.rs. */
export function letterbox(
  r: { x: number; y: number; w: number; h: number },
  vx: [number, number],
  vy: [number, number],
  scaleX?: Scale,
  scaleY?: Scale,
) {
  const span = (v: [number, number], s?: Scale) =>
    s === "log" ? Math.abs(Math.log10(v[1]) - Math.log10(v[0])) : Math.abs(v[1] - v[0]);
  const sx = span(vx, scaleX);
  const sy = span(vy, scaleY);
  if (!(sx > 0 && sy > 0 && Number.isFinite(sx) && Number.isFinite(sy))) return r;
  const k = Math.min(r.w / sx, r.h / sy);
  return { x: r.x + (r.w - sx * k) / 2, y: r.y + (r.h - sy * k) / 2, w: sx * k, h: sy * k };
}

export function layout2D(inp: Layout2DInput): Layout2D {
  const { spec, series, theme: th, width: W, height: H } = inp;
  const sx = inp.scales.x ?? spec.axes.x.scale;
  const sy = inp.scales.y ?? spec.axes.y.scale;
  const tx = ticks(inp.view.x[0], inp.view.x[1], sx, Math.max(2, Math.round(W / 110)));
  const ty = ticks(inp.view.y[0], inp.view.y[1], sy, Math.max(2, Math.round(H / 70)));
  const hasBar = series.some((s, i) => isGrid(s) && !inp.hidden?.has(i));
  const yLabelW = Math.max(18, ...ty.filter((t) => !t.minor).map((t) => textWidth(t.label, 11)));
  const top = inp.title ? 34 : 14;
  const left = Math.ceil(yLabelW + 34);
  const right = hasBar ? 78 : 18;
  const bottom = 44;
  let rect = { x: left, y: top, w: Math.max(10, W - left - right), h: Math.max(10, H - top - bottom) };
  if (spec.aspect === "equal") rect = letterbox(rect, inp.view.x, inp.view.y, sx, sy);
  // A reversed axis runs high to low: swap the pixel ends.
  const [rx, ry] = [!!inp.spec.axes.x.reverse, !!inp.spec.axes.y.reverse];
  const [x0, x1] = rx ? [rect.x + rect.w, rect.x] : [rect.x, rect.x + rect.w];
  const [y0, y1] = ry ? [rect.y, rect.y + rect.h] : [rect.y + rect.h, rect.y];
  const xm: Lin = { d0: inp.view.x[0], d1: inp.view.x[1], r0: x0, r1: x1, scale: sx };
  const ym: Lin = { d0: inp.view.y[0], d1: inp.view.y[1], r0: y0, r1: y1, scale: sy };
  const toPx = (v: number) => mapTo(xm, v);
  const toPy = (v: number) => mapTo(ym, v);
  const toPxW = (w: number) => x0 + ((w - xm.d0) / (xm.d1 - xm.d0)) * (x1 - x0);
  const toPyW = (w: number) => y0 + ((w - ym.d0) / (ym.d1 - ym.d0)) * (y1 - y0);
  const P: Prim[] = [];
  if (inp.background) P.push({ t: "rect", x: 0, y: 0, w: W, h: H, fill: th.bg });

  // Grid
  const gx: number[] = [];
  const gxm: number[] = [];
  for (const t of tx)
    (t.minor ? gxm : gx).push(toPxW(t.w), rect.y, toPxW(t.w), rect.y + rect.h, Number.NaN, Number.NaN);
  for (const t of ty)
    (t.minor ? gxm : gx).push(rect.x, toPyW(t.w), rect.x + rect.w, toPyW(t.w), Number.NaN, Number.NaN);
  if (gxm.length) P.push({ t: "path", pts: gxm, stroke: th.grid, width: 0.5, alpha: 0.6 });
  P.push({ t: "path", pts: gx, stroke: th.grid, width: 1 });

  // Series
  P.push({ t: "clip", ...rect });
  const order = series.map((_, i) => i).filter((i) => !inp.hidden?.has(i));
  // Grids first so lines and marks sit on top.
  order.sort((a, b) => Number(isGrid(series[b]!)) - Number(isGrid(series[a]!)));
  const dim = (i: number) => (inp.hovered != null && inp.hovered !== i ? 0.3 : 1);
  const bars: { s: Series; lo: number; hi: number; cmap?: string }[] = [];
  for (const i of order) {
    const s = series[i]!;
    const col = inp.seriesColor[i] ?? GREY;
    const hot = inp.hovered === i;
    switch (s.kind) {
      case "line": {
        const pts = new Float32Array(s.x.length * 2);
        for (let k = 0; k < s.x.length; k++) {
          pts[k * 2] = toPx(s.x[k]!);
          pts[k * 2 + 1] = toPy(s.y[k]!);
        }
        if (hot) P.push({ t: "path", pts, stroke: col, width: 7, alpha: 0.18 });
        const width = hot ? 2.75 : 2;
        if (s.c) {
          // Colour per point: each segment takes its start point's colour, grouped into few paths.
          for (const [stroke, ks] of tintGroups(s.c, s.cRange, s.colormap)) {
            const seg: number[] = [];
            for (const k of ks) {
              if (k + 1 >= s.x.length) continue;
              seg.push(
                pts[k * 2]!,
                pts[k * 2 + 1]!,
                pts[k * 2 + 2]!,
                pts[k * 2 + 3]!,
                Number.NaN,
                Number.NaN,
              );
            }
            P.push({ t: "path", pts: Float32Array.from(seg), stroke, width, alpha: dim(i) });
          }
          break;
        }
        P.push({
          t: "path",
          pts,
          stroke: col,
          width,
          dash: s.dashed ? [6, 4] : undefined,
          alpha: dim(i),
        });
        break;
      }
      case "points": {
        const pts = new Float32Array(s.x.length * 2);
        for (let k = 0; k < s.x.length; k++) {
          pts[k * 2] = toPx(s.x[k]!);
          pts[k * 2 + 1] = toPy(s.y[k]!);
        }
        const r = (s.size ?? 3.5) * (hot ? 1.35 : 1);
        const groups: [string, ArrayLike<number>][] = s.c
          ? tintGroups(s.c, s.cRange, s.colormap).map(([fill, ks]) => [
              fill,
              Float32Array.from(ks.flatMap((k) => [pts[k * 2]!, pts[k * 2 + 1]!])),
            ])
          : [[col, pts]];
        for (const [fill, g] of groups)
          P.push({
            t: "marks",
            pts: g,
            r,
            fill,
            stroke: s.measured ? th.bg : undefined,
            shape: s.measured ? "diamond" : "circle",
            alpha: dim(i),
          });
        break;
      }
      case "surface":
      case "heatmap": {
        const v = s.kind === "surface" ? s.z : s.v;
        const [lo, hi] = colorRange(s.range, gridRange(v), s.colormap);
        const rgba = colormapRGBA(v, lo, hi, s.colormap);
        const x0 = toPx(s.x[0]);
        const x1 = toPx(s.x[1]);
        const y0 = toPy(s.y[0]);
        const y1 = toPy(s.y[1]);
        // Images draw their first row at the top and first column at the left; grid row 0 is
        // the lowest y, and either axis may run reversed.
        const flipped = new Uint8ClampedArray(rgba.length);
        const [fx, fy] = [x1 < x0, y0 > y1];
        for (let j = 0; j < s.ny; j++)
          for (let c = 0; c < s.nx; c++) {
            const src = (j * s.nx + c) * 4;
            const dst = ((fy ? s.ny - 1 - j : j) * s.nx + (fx ? s.nx - 1 - c : c)) * 4;
            flipped.set(rgba.subarray(src, src + 4), dst);
          }
        P.push({
          t: "image",
          x: Math.min(x0, x1),
          y: Math.min(y0, y1),
          w: Math.abs(x1 - x0),
          h: Math.abs(y1 - y0),
          iw: s.nx,
          ih: s.ny,
          rgba: flipped,
        });
        if (hot)
          P.push({
            t: "rect",
            x: Math.min(x0, x1),
            y: Math.min(y0, y1),
            w: Math.abs(x1 - x0),
            h: Math.abs(y1 - y0),
            stroke: col,
            width: 2,
          });
        if (s.contours?.length) {
          const cx = (c: number) => toPx(s.x[0] + ((s.x[1] - s.x[0]) * c) / Math.max(1, s.nx - 1));
          const cy = (j: number) => toPy(s.y[0] + ((s.y[1] - s.y[0]) * j) / Math.max(1, s.ny - 1));
          const pts = contourSegments(v, s.nx, s.ny, s.contours, cx, cy);
          if (pts.length)
            P.push({ t: "path", pts: Float32Array.from(pts), stroke: th.ink, width: 1.1, alpha: 0.85 });
        }
        bars.push({ s, lo, hi, cmap: s.colormap });
        break;
      }
      case "vectors": {
        const shafts: number[] = [];
        const heads: number[] = [];
        for (let k = 0; k + 2 <= s.origins.length; k += spec.dims) {
          const ox = s.origins[k]!;
          const oy = s.origins[k + 1]!;
          const a = [toPx(ox), toPy(oy)];
          const b = [toPx(ox + s.dirs[k]!), toPy(oy + s.dirs[k + 1]!)];
          shafts.push(a[0]!, a[1]!, b[0]!, b[1]!, Number.NaN, Number.NaN);
          heads.push(...arrowHead(a[0]!, a[1]!, b[0]!, b[1]!, hot ? 11 : 9), Number.NaN, Number.NaN);
        }
        P.push({ t: "path", pts: shafts, stroke: col, width: hot ? 2.25 : 1.5, alpha: dim(i) });
        P.push({ t: "path", pts: heads, fill: col, close: true, alpha: dim(i) });
        break;
      }
      case "mesh": {
        const pos = s.positions;
        const idx = s.indices ?? Uint32Array.from({ length: pos.length / 3 }, (_, k) => k);
        const tri: number[] = [];
        for (let k = 0; k + 2 < idx.length; k += 3) {
          for (const q of [idx[k]!, idx[k + 1]!, idx[k + 2]!])
            tri.push(toPx(pos[q * 3]!), toPy(pos[q * 3 + 1]!));
          tri.push(Number.NaN, Number.NaN);
        }
        P.push({ t: "path", pts: tri, fill: col, alpha: 0.22 * dim(i), close: true });
        P.push({
          t: "path",
          pts: tri,
          stroke: col,
          width: hot ? 1.5 : 0.75,
          alpha: 0.8 * dim(i),
          close: true,
        });
        break;
      }
      case "hline": {
        const y = toPy(s.y);
        P.push({
          t: "path",
          pts: [rect.x, y, rect.x + rect.w, y],
          stroke: col,
          width: hot ? 2 : 1.25,
          dash: [5, 4],
          alpha: dim(i),
        });
        P.push({
          t: "text",
          x: rect.x + rect.w - 6,
          y: y - 3,
          s: s.label,
          size: 10.5,
          color: col,
          anchor: "end",
          baseline: "bottom",
        });
        break;
      }
    }
  }
  P.push({ t: "unclip" });

  // Frame, ticks, labels
  P.push({ t: "rect", ...rect, stroke: th.frame, width: 1 });
  const tickPts: number[] = [];
  for (const t of tx) {
    const x = toPxW(t.w);
    tickPts.push(x, rect.y + rect.h, x, rect.y + rect.h + (t.minor ? 2.5 : 4.5), Number.NaN, Number.NaN);
    if (!t.minor)
      P.push({
        t: "text",
        x,
        y: rect.y + rect.h + 8,
        s: t.sup ? "10" : t.label,
        sup: t.sup,
        size: 11,
        color: th.muted,
        anchor: "middle",
        baseline: "top",
      });
  }
  for (const t of ty) {
    const y = toPyW(t.w);
    tickPts.push(rect.x, y, rect.x - (t.minor ? 2.5 : 4.5), y, Number.NaN, Number.NaN);
    if (!t.minor)
      P.push({
        t: "text",
        x: rect.x - 8,
        y,
        s: t.sup ? "10" : t.label,
        sup: t.sup,
        size: 11,
        color: th.muted,
        anchor: "end",
        baseline: "middle",
      });
  }
  P.push({ t: "path", pts: tickPts, stroke: th.frame, width: 1 });
  P.push({
    t: "text",
    x: rect.x + rect.w / 2,
    // Under the plot area, which a letterbox can lift off the panel's bottom edge.
    y: rect.y + rect.h + bottom - 8,
    s: axisTitle(spec.axes.x),
    size: 12,
    weight: 600,
    color: inp.axisColor.x ?? th.ink,
    anchor: "middle",
    baseline: "bottom",
  });
  P.push({
    t: "text",
    x: rect.x - left + 14,
    y: rect.y + rect.h / 2,
    s: axisTitle(spec.axes.y),
    size: 12,
    weight: 600,
    color: inp.axisColor.y ?? th.ink,
    anchor: "middle",
    baseline: "middle",
    rot: -90,
  });
  if (inp.title)
    P.push({
      t: "text",
      x: rect.x,
      y: 12,
      s: spec.title,
      size: 13,
      weight: 600,
      color: th.ink,
      baseline: "top",
    });

  // Colorbar for the first visible grid
  const bar = bars[0];
  if (bar) {
    const bx = rect.x + rect.w + 14;
    const bw = 12;
    const steps = 64;
    const rgba = new Uint8ClampedArray(steps * 4);
    for (let k = 0; k < steps; k++) {
      const [r, g, b] = sampleColormap(bar.cmap, 1 - k / (steps - 1));
      rgba.set([r * 255, g * 255, b * 255, 255], k * 4);
    }
    P.push({ t: "image", x: bx, y: rect.y, w: bw, h: rect.h, iw: 1, ih: steps, rgba });
    P.push({ t: "rect", x: bx, y: rect.y, w: bw, h: rect.h, stroke: th.frame, width: 0.75 });
    const bt = ticks(bar.lo, bar.hi, "linear", Math.max(2, Math.round(rect.h / 60)));
    for (const t of bt) {
      const y = rect.y + rect.h - ((t.w - bar.lo) / (bar.hi - bar.lo || 1)) * rect.h;
      P.push({ t: "path", pts: [bx + bw, y, bx + bw + 3, y], stroke: th.frame, width: 1 });
      P.push({ t: "text", x: bx + bw + 5, y, s: t.label, size: 10, color: th.muted, baseline: "middle" });
    }
  }

  // Legend
  const named = order.filter((i) => series[i]!.kind !== "hline");
  if (inp.legend && named.length > 1) {
    const rows = named.map((i) => ({ i, s: series[i]!.label, w: textWidth(series[i]!.label, 11) }));
    const lw = Math.max(...rows.map((r) => r.w)) + 34;
    const lh = rows.length * 17 + 8;
    const lx = rect.x + rect.w - lw - 8;
    const ly = rect.y + 8;
    P.push({ t: "rect", x: lx, y: ly, w: lw, h: lh, fill: th.bg, stroke: th.grid, width: 1 });
    rows.forEach((r, k) => {
      const y = ly + 12 + k * 17;
      const s = series[r.i]!;
      const col = inp.seriesColor[r.i] ?? GREY;
      if (s.kind === "points")
        P.push({
          t: "marks",
          pts: [lx + 15, y],
          r: 3.5,
          fill: col,
          shape: s.measured ? "diamond" : "circle",
        });
      else if (isGrid(s))
        P.push({
          t: "rect",
          x: lx + 9,
          y: y - 5,
          w: 12,
          h: 10,
          fill: cssColor(sampleColormap(s.colormap, 0.6)),
        });
      else
        P.push({
          t: "path",
          pts: [lx + 8, y, lx + 22, y],
          stroke: col,
          width: 2,
          dash: s.kind === "line" && s.dashed ? [4, 3] : undefined,
        });
      P.push({ t: "text", x: lx + 28, y, s: r.s, size: 11, color: th.ink, baseline: "middle" });
    });
  }
  return { prims: P, rect, xm, ym };
}

/** The data value under a screen position, and the nearest drawn point within `px` pixels. */
export function pick2D(
  l: Layout2D,
  series: Series[],
  hidden: Set<number>,
  mx: number,
  my: number,
  px = 12,
): { series: number; x: number; y: number } | null {
  let best: { series: number; x: number; y: number; d: number } | null = null;
  series.forEach((s, i) => {
    if (hidden.has(i) || (s.kind !== "line" && s.kind !== "points")) return;
    for (let k = 0; k < s.x.length; k++) {
      const x = s.x[k]!;
      const y = s.y[k]!;
      const d = Math.hypot(mapTo(l.xm, x) - mx, mapTo(l.ym, y) - my);
      if (d < px && (!best || d < best.d)) best = { series: i, x, y, d };
    }
  });
  return best;
}

/** The colormap range: the fixed one when usable, else the data's; diverging maps centre on zero. */
function colorRange(
  fixed: [number, number] | undefined,
  data: [number, number],
  cmap?: string,
): [number, number] {
  if (fixed && Number.isFinite(fixed[0]) && Number.isFinite(fixed[1]) && fixed[0] !== fixed[1])
    return [Math.min(...fixed), Math.max(...fixed)];
  if (cmap && DIVERGING.has(cmap)) {
    const m = Math.max(Math.abs(data[0]), Math.abs(data[1]), 1e-30);
    return [-m, m];
  }
  return data;
}

/** Points grouped by their colormap colour (64 steps), so a vector figure stays small. */
function tintGroups(
  c: ArrayLike<number>,
  fixed: [number, number] | undefined,
  cmap?: string,
): [string, number[]][] {
  let lo = Number.POSITIVE_INFINITY;
  let hi = Number.NEGATIVE_INFINITY;
  for (let k = 0; k < c.length; k++)
    if (Number.isFinite(c[k]!)) {
      lo = Math.min(lo, c[k]!);
      hi = Math.max(hi, c[k]!);
    }
  [lo, hi] = colorRange(fixed, lo <= hi ? [lo, hi] : [0, 1], cmap);
  const out = new Map<string, number[]>();
  for (let k = 0; k < c.length; k++) {
    const v = c[k]!;
    const key = Number.isFinite(v)
      ? cssColor(sampleColormap(cmap, Math.round(((v - lo) / (hi - lo || 1)) * 63) / 63))
      : "#e24b4a";
    const g = out.get(key);
    if (g) g.push(k);
    else out.set(key, [k]);
  }
  return [...out];
}

/** Marching squares: contour segments of a row-major grid, as a NaN-separated pixel path. */
function contourSegments(
  v: ArrayLike<number>,
  nx: number,
  ny: number,
  levels: number[],
  px: (c: number) => number,
  py: (j: number) => number,
): number[] {
  const out: number[] = [];
  const at = (c: number, j: number) => v[j * nx + c]!;
  for (const L of levels) {
    for (let j = 0; j + 1 < ny; j++)
      for (let c = 0; c + 1 < nx; c++) {
        const q = [at(c, j), at(c + 1, j), at(c + 1, j + 1), at(c, j + 1)];
        if (!q.every(Number.isFinite)) continue;
        const corners: [number, number][] = [
          [c, j],
          [c + 1, j],
          [c + 1, j + 1],
          [c, j + 1],
        ];
        const hits: number[] = [];
        for (let e = 0; e < 4; e++) {
          const a = q[e]!;
          const b = q[(e + 1) % 4]!;
          if (a < L === b < L) continue;
          const t = (L - a) / (b - a);
          const [ca, ja] = corners[e]!;
          const [cb, jb] = corners[(e + 1) % 4]!;
          hits.push(px(ca + (cb - ca) * t), py(ja + (jb - ja) * t));
        }
        for (let h = 0; h + 3 < hits.length; h += 4)
          out.push(hits[h]!, hits[h + 1]!, hits[h + 2]!, hits[h + 3]!, Number.NaN, Number.NaN);
      }
  }
  return out;
}
