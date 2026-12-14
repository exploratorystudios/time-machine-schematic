// The "Analyze" section: numbers read off whatever series is drawn (extrema, zeros, pole
// candidates, integrals, derivatives, limits), marked on the plot and listed for copying.
import { useEffect, useRef, useState } from "react";
import { create } from "zustand";
import { Copy, X } from "@/components/icons";
import { cn } from "@/lib/utils";
import {
  areaIntegral,
  fmt,
  type Grid,
  gridExtrema,
  gridGradient,
  gridMinMax,
  gridOf,
  gridPoles,
  gridZeros,
  type Line2,
  limitTable,
  lineArea,
  lineDerivative,
  lineIntegral,
  lineMinMax,
  lineZeros,
  type Pt,
  sampleGrid,
  sampleLine,
} from "./analyze";
import type { PlotSpec, Series } from "./contract";
import type { PlotModel } from "./model";
import { formatPath, usePathDraw } from "./path-draw";
import { Section } from "./section";

/** What a mounted plot lets the Analyze section read, by spec id. */
export interface LivePlot {
  model: () => PlotModel;
  /** The 2D window on screen, if any. */
  window: () => { x: [number, number]; y: [number, number] } | null;
  /** The series at other params (a finer `detail`), at the current time. */
  evalAt: (patch: Record<string, number>) => Series[];
}
const live = new Map<string, LivePlot>();
export function registerLive(id: string, p: LivePlot) {
  live.set(id, p);
  liveChanged();
  return () => {
    if (live.get(id) === p) live.delete(id);
    liveChanged();
  };
}
/** Tell open Analyze sections that what a plot draws changed (new series, new resolution). */
export const liveChanged = () => useAnalysis.setState((s) => ({ ver: s.ver + 1 }));

/** Analysis marks drawn on top of a plot, and the readout, by spec id. Not persisted. */
export const useAnalysis = create<{
  ver: number;
  marks: Record<string, Series[]>;
  rows: Record<string, string[]>;
  setMarks: (id: string, s: Series[]) => void;
  addRows: (id: string, r: string[]) => void;
  clear: (id: string) => void;
}>((set) => ({
  ver: 0,
  marks: {},
  rows: {},
  setMarks: (id, s) => set((st) => ({ marks: { ...st.marks, [id]: s } })),
  addRows: (id, r) => set((st) => ({ rows: { ...st.rows, [id]: [...(st.rows[id] ?? []), ...r] } })),
  clear: (id) => set((st) => ({ marks: { ...st.marks, [id]: [] }, rows: { ...st.rows, [id]: [] } })),
}));
const NO_MARKS: Series[] = [];
export const useMarks = (id: string) => useAnalysis((s) => s.marks[id]) ?? NO_MARKS;

type Target = { index: number; label: string; line?: Line2; grid?: Grid; dims: 2 | 3 };

function targets(m: PlotModel): Target[] {
  const out: Target[] = [];
  m.series.forEach((s, index) => {
    if (s.label.startsWith("analysis:")) return;
    const grid = gridOf(s);
    if (grid) out.push({ index, label: s.label, grid, dims: m.spec.dims });
    else if (s.kind === "line" && m.spec.dims === 2) out.push({ index, label: s.label, line: s, dims: 2 });
  });
  return out;
}

const parsePath = (text: string): Pt[] =>
  text
    .split(/;|\n/)
    .map((p) => p.split(",").map((v) => Number(v.trim())))
    .filter((p) => p.length === 2 && p.every(Number.isFinite)) as Pt[];

const BTN =
  "rounded-md border border-line bg-surface px-2 py-1 text-[11px] text-ink hover:bg-surface-sunken disabled:opacity-40";
const INPUT =
  "h-6 min-w-0 rounded-md border border-line bg-surface px-1.5 font-mono text-[11px] text-ink placeholder:text-ink-muted/60";

export function AnalyzeSection({
  spec,
  panel,
}: {
  spec: Pick<PlotSpec, "id" | "dims" | "params">;
  panel?: boolean;
}) {
  const id = spec.id;
  const rows = useAnalysis((s) => s.rows[id]) ?? [];
  useAnalysis((s) => s.ver);
  const { setMarks, addRows, clear } = useAnalysis.getState();
  const [pick, setPick] = useState(0);
  const [path, setPath] = useState("");
  const [probe, setProbe] = useState("");
  const [limitAt, setLimitAt] = useState("");
  const [limitAxis, setLimitAxis] = useState<"x" | "y">("x");
  const p = live.get(id);
  const list = p ? targets(p.model()) : [];
  const t = list[Math.min(pick, list.length - 1)];
  const marks = useMarks(id);
  const pad = panel ? "px-2.5" : "";
  const drawing = usePathDraw((s) => s.id === id);
  const drawn = usePathDraw((s) => (s.id === id ? s.pts : null));
  const done = usePathDraw((s) => s.done);

  // Marks sit on the surface in 3D (z = value) and in the plane in 2D.
  const pts = (label: string, ps: { x: number; y: number; v?: number }[], size = 6): Series => ({
    kind: "points",
    label: `analysis: ${label}`,
    color: "#f5c542",
    size,
    x: ps.map((q) => q.x),
    y: t?.line ? ps.map((q) => q.v ?? q.y) : ps.map((q) => q.y),
    ...(t?.dims === 3 && t.grid ? { z: ps.map((q) => q.v ?? 0) } : {}),
  });
  const add = (s: Series[]) =>
    setMarks(id, [...marks.filter((m) => !s.some((n) => n.label === m.label)), ...s]);
  const head = (what: string) => `${what} of ${t?.label} (sampled):`;
  const view = () => {
    const w = p?.window();
    const m = p?.model();
    return w ?? (m ? { x: m.extent.x, y: m.extent.y } : null);
  };

  const run = {
    minmax: () => {
      if (!t) return;
      if (t.line) {
        const mm = lineMinMax(t.line);
        const z = lineZeros(t.line);
        addRows(
          id,
          [
            head("Min, max, zeros"),
            mm ? `  min ${fmt(mm.min.v)} at x = ${fmt(mm.min.x)}` : "  no finite samples",
            mm ? `  max ${fmt(mm.max.v)} at x = ${fmt(mm.max.x)}` : "",
            `  ${z.length} zero${z.length === 1 ? "" : "s"}${z.length ? `: x = ${z.slice(0, 12).map(fmt).join(", ")}${z.length > 12 ? " …" : ""}` : ""}`,
          ].filter(Boolean),
        );
        add([
          pts("min / max", mm ? [mm.min, mm.max].map((e) => ({ x: e.x, y: e.v })) : []),
          pts(
            "zeros",
            z.map((x) => ({ x, y: 0, v: 0 })),
            5,
          ),
        ]);
      } else if (t.grid) {
        const mm = gridMinMax(t.grid);
        const z = gridZeros(t.grid);
        addRows(
          id,
          [
            head("Min, max, zero contour"),
            mm ? `  min ${fmt(mm.min.v)} at (${fmt(mm.min.x)}, ${fmt(mm.min.y)})` : "  no finite samples",
            mm ? `  max ${fmt(mm.max.v)} at (${fmt(mm.max.x)}, ${fmt(mm.max.y)})` : "",
            `  zero contour: ${z.length} crossing${z.length === 1 ? "" : "s"} between samples`,
          ].filter(Boolean),
        );
        add([
          pts("min / max", mm ? [mm.min, mm.max] : []),
          pts(
            "zero contour",
            z.map(([x, y]) => ({ x, y, v: 0 })),
            3,
          ),
        ]);
      }
    },
    extrema: () => {
      if (!t?.grid) return;
      const e = gridExtrema(t.grid);
      addRows(id, [
        head("Local extrema (bigger than all 8 neighbours)"),
        ...(e.length
          ? e.map((q) => `  ${q.kind} ${fmt(q.v)} at (${fmt(q.x)}, ${fmt(q.y)})`)
          : ["  none inside the grid"]),
      ]);
      add([pts("local extrema", e)]);
    },
    poles: () => {
      if (!t?.grid) return;
      const c = gridPoles(t.grid);
      addRows(id, [
        head("Pole candidates (non-finite samples, or |f| peaks over 25× the median)"),
        ...(c.length
          ? c.map(
              (q) =>
                `  ${q.why === "spike" ? "spike" : "not finite"} ${fmt(q.v)} at (${fmt(q.x)}, ${fmt(q.y)})`,
            )
          : ["  none: no sample blows up at this resolution"]),
        "  Candidates only: samples cannot tell a pole from a narrow peak. Raise the resolution to check.",
      ]);
      add([
        pts(
          "pole candidates",
          c.map((q) => ({ ...q, v: Number.isFinite(q.v) ? q.v : 0 })),
          9,
        ),
      ]);
    },
    gradient: () => {
      if (!t) return;
      if (t.line) {
        const d = lineDerivative(t.line);
        add([{ kind: "line", label: "analysis: dy/dx", color: "#f5c542", dashed: true, x: d.x, y: d.y }]);
        addRows(id, [head("Derivative dy/dx"), "  drawn dashed (central differences between samples)"]);
      } else if (t.grid) {
        const g = gridGradient(t.grid);
        const s = p!.model().series[t.index]!;
        add([
          s.kind === "surface"
            ? {
                kind: "surface",
                label: "analysis: |∇f|",
                nx: g.nx,
                ny: g.ny,
                x: g.x,
                y: g.y,
                z: g.v as Float32Array,
                colormap: "magma",
              }
            : {
                kind: "heatmap",
                label: "analysis: |∇f|",
                nx: g.nx,
                ny: g.ny,
                x: g.x,
                y: g.y,
                v: g.v as Float32Array,
                colormap: "magma",
              },
        ]);
        addRows(id, [
          head("Gradient magnitude |∇f|"),
          "  drawn as its own layer (central differences); hide the original in the outliner (T) to compare",
        ]);
      }
    },
    area: () => {
      if (!t) return;
      const w = view();
      if (!w) return;
      if (t.line) {
        addRows(id, [
          head(`∫ y dx over x in [${fmt(w.x[0])}, ${fmt(w.x[1])}]`),
          `  ${fmt(lineArea(t.line, w.x[0], w.x[1]))} (trapezoid on the samples)`,
        ]);
      } else if (t.grid) {
        addRows(id, [
          head(`∬ f dx dy over x [${fmt(w.x[0])}, ${fmt(w.x[1])}], y [${fmt(w.y[0])}, ${fmt(w.y[1])}]`),
          `  ${fmt(areaIntegral(t.grid, w.x, w.y))} (trapezoid on bilinear samples)`,
        ]);
      }
    },
    lineInt: () => {
      if (!t?.grid) return;
      const g = t.grid;
      const ps = parsePath(path);
      const route: Pt[] =
        ps.length >= 2
          ? ps
          : [
              [g.x[0], g.y[0]],
              [g.x[1], g.y[1]],
            ];
      const r = lineIntegral(g, route);
      addRows(id, [
        head(`∫ f ds along ${route.map(([x, y]) => `(${fmt(x)}, ${fmt(y)})`).join(" → ")}`),
        `  ${fmt(r.value)} over length ${fmt(r.length)}${r.outside ? `, ${fmt(r.outside)} of it outside the grid (skipped)` : ""}`,
      ]);
      add([
        {
          kind: "line",
          label: "analysis: path",
          color: "#f5c542",
          x: route.map((q) => q[0]),
          y: route.map((q) => q[1]),
          ...(t.dims === 3 ? { z: route.map((q) => sampleGrid(g, q[0], q[1])) } : {}),
        },
      ]);
    },
    probe: () => {
      if (!t) return;
      const v = probe.split(",").map((s) => Number(s.trim()));
      if (t.line && Number.isFinite(v[0])) {
        addRows(id, [
          head(`Value at x = ${fmt(v[0]!)}`),
          `  ${fmt(sampleLine(t.line, v[0]!))} (linear between samples)`,
        ]);
      } else if (t.grid && v.length === 2 && v.every(Number.isFinite)) {
        addRows(id, [
          head(`Value at (${fmt(v[0]!)}, ${fmt(v[1]!)})`),
          `  ${fmt(sampleGrid(t.grid, v[0]!, v[1]!))} (bilinear)`,
        ]);
      }
    },
    limit: () => {
      if (!t || !p) return;
      const v = limitAt.split(",").map((s) => Number(s.trim()));
      if (!Number.isFinite(v[0])) return;
      const m = p.model();
      const valueAt = (series: Series[]): ((x: number) => number) | null => {
        const s = series[t.index];
        if (!s) return null;
        if (t.line && s.kind === "line") return (x) => sampleLine(s, x);
        const g = gridOf(s);
        if (!g) return null;
        const y0 = v[1] ?? 0;
        return limitAxis === "x" ? (x) => sampleGrid(g, x, y0) : (y) => sampleGrid(g, v[1] ?? 0, y);
      };
      const f = valueAt(m.series);
      if (!f) return;
      const x0 = v[0]!;
      const ext = limitAxis === "x" || t.line ? m.extent.x : m.extent.y;
      const span = Math.abs(ext[1] - ext[0]) || 1;
      const finer = spec.params?.some((q) => q.id === "detail") ? valueAt(p.evalAt({ detail: 8 })) : null;
      const where = t.line
        ? `x → ${fmt(x0)}`
        : limitAxis === "x"
          ? `x → ${fmt(x0)} at y = ${fmt(v[1] ?? 0)}`
          : `y → ${fmt(x0)} at x = ${fmt(v[1] ?? 0)}`;
      const lines: string[] = [head(`Limit ${where}`)];
      for (const side of [-1, 1] as const) {
        lines.push(`  from ${side < 0 ? "below" : "above"}:`);
        const at = limitTable(f, x0, side, span, 5);
        const fine = finer ? limitTable(finer, x0, side, span, 5) : null;
        for (const [k, r] of at.entries())
          lines.push(
            `    h ${fmt(r.h)}: ${fmt(r.value)}${fine ? `  ·  at 8× resolution ${fmt(fine[k]!.value)}` : ""}`,
          );
      }
      lines.push("  Steps below the sample spacing only interpolate between samples.");
      addRows(id, lines);
      add([
        pts(
          "limit point",
          [
            {
              x: t.line || limitAxis === "x" ? x0 : (v[1] ?? 0),
              y: t.line ? 0 : limitAxis === "x" ? (v[1] ?? 0) : x0,
              v: f(x0),
            },
          ],
          8,
        ),
      ]);
    },
  };

  // A clicked-out path fills the path field as it grows and runs ∫ f ds when finished.
  // biome-ignore lint/correctness/useExhaustiveDependencies: follows the drawn points only
  useEffect(() => {
    if (!drawn) return;
    setPath(formatPath(drawn));
    if (drawn.length)
      add([
        {
          kind: "line",
          label: "analysis: path",
          color: "#f5c542",
          x: drawn.map((q) => q[0]),
          y: drawn.map((q) => q[1]),
        },
        pts(
          "path points",
          drawn.map(([x, y]) => ({ x, y })),
          5,
        ),
      ]);
  }, [drawn]);
  const pending = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once per finished path
  useEffect(() => {
    if (!pending.current) return;
    pending.current = false;
    if (parsePath(path).length >= 2) run.lineInt();
  }, [done]);
  useEffect(() => {
    if (!drawing && !usePathDraw.getState().pts.length) pending.current = false;
  }, [drawing]);

  return (
    <Section id="analyze" title="Analyze" panel={panel} defaultClosed>
      <div className={cn("flex flex-col gap-2 text-xs", pad)} data-analyze-section>
        <p className="text-[10px] leading-snug text-ink-muted">
          Numbers from his sampled values on screen, not symbolic math. Hover the plot to read a value.
        </p>
        {!t ? (
          <p className="text-ink-muted">
            {p ? "Nothing to analyze here: needs a 2D line or a heatmap or surface." : "Drawing…"}
          </p>
        ) : (
          <>
            {list.length > 1 && (
              <select
                aria-label="Series to analyze"
                value={Math.min(pick, list.length - 1)}
                onChange={(e) => setPick(Number(e.target.value))}
                className="h-7 rounded-md border border-line bg-surface px-1.5 text-xs text-ink"
              >
                {list.map((s, k) => (
                  <option key={s.index} value={k}>
                    {s.label}
                  </option>
                ))}
              </select>
            )}
            <div className="flex flex-wrap gap-1">
              <button type="button" className={BTN} onClick={run.minmax}>
                {t.grid ? "Min, max, zero contour" : "Min, max, zeros"}
              </button>
              {t.grid && (
                <>
                  <button type="button" className={BTN} onClick={run.extrema}>
                    Local extrema
                  </button>
                  <button type="button" className={BTN} onClick={run.poles}>
                    Pole candidates
                  </button>
                </>
              )}
              <button type="button" className={BTN} onClick={run.gradient}>
                {t.grid ? "Gradient |∇f|" : "Derivative"}
              </button>
              <button type="button" className={BTN} onClick={run.area}>
                {t.grid ? "∬ over view" : "∫ over view"}
              </button>
            </div>
            {t.grid && (
              <div className="flex items-center gap-1">
                <input
                  aria-label="Line integral path"
                  placeholder="path: x,y; x,y (default: diagonal)"
                  value={path}
                  onChange={(e) => setPath(e.target.value)}
                  className={cn(INPUT, "flex-1")}
                />
                {t.dims === 2 && (
                  <button
                    type="button"
                    className={cn(BTN, drawing && "border-accent text-accent")}
                    aria-pressed={drawing}
                    title="Click points on the plot; double-click or Enter finishes, Esc cancels"
                    onClick={() => {
                      const d = usePathDraw.getState();
                      if (drawing) {
                        pending.current = d.pts.length >= 2;
                        d.finish();
                      } else {
                        pending.current = true;
                        d.start(id);
                      }
                    }}
                  >
                    {drawing ? "Done" : "Draw"}
                  </button>
                )}
                <button type="button" className={BTN} onClick={run.lineInt}>
                  ∫ f ds
                </button>
              </div>
            )}
            {drawing && (
              <p className="text-[10px] text-accent">
                Click points on the plot ({drawn?.length ?? 0} so far). Double-click or Enter finishes, Esc
                cancels.
              </p>
            )}
            <div className="flex items-center gap-1">
              <input
                aria-label="Probe at"
                placeholder={t.grid ? "probe at x, y" : "probe at x"}
                value={probe}
                onChange={(e) => setProbe(e.target.value)}
                className={cn(INPUT, "flex-1")}
              />
              <button type="button" className={BTN} onClick={run.probe}>
                Probe
              </button>
            </div>
            <div className="flex items-center gap-1">
              <input
                aria-label="Limit toward"
                placeholder={
                  t.grid
                    ? limitAxis === "x"
                      ? "limit x → a, at y = b: a, b"
                      : "limit y → a, at x = b: a, b"
                    : "limit x → a"
                }
                value={limitAt}
                onChange={(e) => setLimitAt(e.target.value)}
                className={cn(INPUT, "flex-1")}
              />
              {t.grid && (
                <select
                  aria-label="Limit along"
                  value={limitAxis}
                  onChange={(e) => setLimitAxis(e.target.value as "x" | "y")}
                  className="h-6 rounded-md border border-line bg-surface px-1 text-[11px] text-ink"
                >
                  <option value="x">along x</option>
                  <option value="y">along y</option>
                </select>
              )}
              <button type="button" className={BTN} onClick={run.limit}>
                Limit
              </button>
            </div>
          </>
        )}
        {rows.length > 0 && (
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-1">
              <span className="flex-1 text-ink-muted">Results</span>
              <button
                type="button"
                title="Copy the results"
                aria-label="Copy the results"
                onClick={() => navigator.clipboard?.writeText(rows.join("\n"))}
                className="grid size-6 place-items-center rounded text-ink-muted hover:bg-ink/10 hover:text-ink [&_svg]:size-3.5"
              >
                <Copy />
              </button>
              <button
                type="button"
                title="Clear results and marks"
                aria-label="Clear results and marks"
                onClick={() => clear(id)}
                className="grid size-6 place-items-center rounded text-ink-muted hover:bg-ink/10 hover:text-ink [&_svg]:size-3.5"
              >
                <X />
              </button>
            </div>
            <pre
              className="max-h-56 overflow-auto rounded-md bg-surface-sunken p-1.5 font-mono text-[10px] leading-snug whitespace-pre-wrap text-ink"
              data-analysis-rows
            >
              {rows.join("\n")}
            </pre>
          </div>
        )}
      </div>
    </Section>
  );
}
