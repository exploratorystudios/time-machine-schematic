import { useEffect, useImperativeHandle, useRef, useState } from "react";
import type { Extent } from "./data";
import { drawCanvas } from "./draw";
import type { Pick, PlotEngine } from "./engine";
import type { Theme } from "./layout2d";
import type { PlotModel } from "./model";
import { usePathDraw } from "./path-draw";
import { formatNumber, type Lin, mapFrom, mapTo } from "./scale";
import { isGrid } from "./style";
import { type Animator, useEngine, useModelFeed } from "./use-engine";
import { type ViewportApi, WheelHint } from "./view3d";

export type Window2D = { x: [number, number]; y: [number, number] };

/** The default 2D window: the data extent, padded unless a grid fills it exactly. */
export function homeWindow(m: Pick_<PlotModel, "extent" | "series" | "spec">): Window2D {
  const pad = (r: [number, number], k: number): [number, number] => [
    r[0] - (r[1] - r[0]) * k,
    r[1] + (r[1] - r[0]) * k,
  ];
  const onlyGrids = m.series.length > 0 && m.series.every((s) => isGrid(s) || s.kind === "hline");
  const e: Extent = m.extent;
  return {
    x: m.spec.axes.x.range || onlyGrids ? e.x : pad(e.x, 0.03),
    y: m.spec.axes.y.range || onlyGrids ? e.y : pad(e.y, 0.06),
  };
}
type Pick_<T, K extends keyof T> = { [P in K]: T[P] };

interface Frame {
  rect: { x: number; y: number; w: number; h: number };
  xm: Lin;
  ym: Lin;
}
interface Snap {
  series: number;
  x: number;
  y: number;
  value?: number;
}

/** The data point a pick lands on: a marker, the nearest spot along a line segment, a grid cell. */
function snapOf(m: PlotModel, f: Frame, p: Pick, mx: number, my: number): Snap | null {
  const s = m.series[p.series];
  if (!s) return null;
  const k = p.element;
  if (s.kind === "points") return { series: p.series, x: s.x[k]!, y: s.y[k]! };
  if (s.kind === "line") {
    const a = [mapTo(f.xm, s.x[k]!), mapTo(f.ym, s.y[k]!)] as const;
    const b = [mapTo(f.xm, s.x[k + 1]!), mapTo(f.ym, s.y[k + 1]!)] as const;
    const d = [b[0] - a[0], b[1] - a[1]] as const;
    const len2 = d[0] * d[0] + d[1] * d[1];
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((mx - a[0]) * d[0] + (my - a[1]) * d[1]) / len2)) : 0;
    // Snap to a vertex when the cursor is near one, else slide along the segment.
    const near = t * Math.sqrt(len2) < 8 ? 0 : (1 - t) * Math.sqrt(len2) < 8 ? 1 : t;
    return {
      series: p.series,
      x: mapFrom(f.xm, a[0] + d[0] * near),
      y: mapFrom(f.ym, a[1] + d[1] * near),
    };
  }
  if (s.kind === "heatmap" || s.kind === "surface")
    return {
      series: p.series,
      x: mapFrom(f.xm, mx),
      y: mapFrom(f.ym, my),
      value: (s.kind === "heatmap" ? s.v : s.z)[k],
    };
  return { series: p.series, x: mapFrom(f.xm, mx), y: mapFrom(f.ym, my) };
}

/** A 2D viewport on the Rust engine: data and grid on the GPU, labels and legend on a canvas above. */
export function View2D({
  model,
  hidden,
  hovered,
  theme,
  windowRef,
  apiRef,
  onHoverSeries,
  onWindow,
  forceWebGL,
  animator,
  smooth,
}: {
  model: PlotModel;
  hidden: Set<number>;
  hovered: number | null;
  theme: Theme;
  windowRef: React.RefObject<Window2D | null>;
  apiRef?: React.Ref<ViewportApi>;
  onHoverSeries?: (i: number | null) => void;
  /** Called when the user pans or zooms (not when the window follows the data). */
  onWindow?: (w: Window2D) => void;
  forceWebGL?: boolean;
  /** Moves an animated plot in time from the engine's own frame loop. */
  animator?: React.RefObject<Animator | null>;
  /** Interpolate heatmaps between samples. */
  smooth?: boolean;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const [hint, setHint] = useState(false);
  const hintT = useRef(0);
  const frame = useRef<Frame | null>(null);
  const [cross, setCross] = useState<{ x: number; y: number; snap: Snap | null } | null>(null);
  const feed = useModelFeed({ model, hidden, hovered, theme, animator });
  const live = useRef({ model, onWindow });
  live.current = { model: feed.shown.current, onWindow };
  /** The last window reported or set from outside, so neither echoes back. */
  const lastWin = useRef<Window2D | null>(null);

  const view = useEngine({
    wrap,
    canvas,
    forceWebGL,
    onBeforeFrame: (eng, now) => {
      const moved = feed.beforeFrame(eng, now);
      if (moved) live.current.model = feed.shown.current;
      return moved;
    },
    onReady: (eng) => {
      const w = windowRef.current;
      if (w) eng.wasm.set_window(w.x[0], w.x[1], w.y[0], w.y[1], true);
    },
    onFrame: (eng, size) => {
      const rect = eng.rect();
      const win = eng.window();
      const sc = live.current.model.scales;
      const ax = live.current.model.spec.axes;
      const [x0, x1] = ax.x.reverse ? [rect.x + rect.w, rect.x] : [rect.x, rect.x + rect.w];
      const [y0, y1] = ax.y.reverse ? [rect.y, rect.y + rect.h] : [rect.y + rect.h, rect.y];
      frame.current = {
        rect,
        xm: { d0: win.x[0], d1: win.x[1], r0: x0, r1: x1, scale: sc.x },
        ym: { d0: win.y[0], d1: win.y[1], r0: y0, r1: y1, scale: sc.y },
      };
      // Only a window the user chose is worth restoring; otherwise the view keeps following the data.
      const user = eng.wasm.window_is_user();
      windowRef.current = user ? win : null;
      const prev = lastWin.current;
      if (
        user &&
        (!prev ||
          prev.x[0] !== win.x[0] ||
          prev.x[1] !== win.x[1] ||
          prev.y[0] !== win.y[0] ||
          prev.y[1] !== win.y[1])
      ) {
        lastWin.current = win;
        live.current.onWindow?.(win);
      }
      const c = overlay.current;
      const ctx = c?.getContext("2d");
      if (!c || !ctx || !wrap.current) return;
      const w = Math.round(size.w * size.dpr);
      const h = Math.round(size.h * size.dpr);
      if (c.width !== w || c.height !== h) {
        c.width = w;
        c.height = h;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
      drawCanvas(ctx, eng.overlay(), getComputedStyle(wrap.current).fontFamily);
    },
  });
  const { engine, touch } = view;
  const act = (f: (e: PlotEngine) => void) => {
    const e = engine.current;
    if (!e) return;
    f(e);
    touch();
  };
  const home = () => act((e) => e.wasm.frame_all(performance.now()));

  useImperativeHandle(apiRef, () => ({
    frameAll: home,
    toggleOrtho: () => {},
    setWindow: (w) => {
      windowRef.current = w;
      lastWin.current = w;
      act((e) => e.wasm.set_window(w.x[0], w.x[1], w.y[0], w.y[1], true));
    },
  }));

  // biome-ignore lint/correctness/useExhaustiveDependencies: `view.ready` re-applies it to a new engine
  useEffect(() => {
    act((e) => e.wasm.set_smooth(!!smooth));
  }, [smooth, view.ready]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `view.ready` re-runs this once the engine exists
  useEffect(() => {
    act((e) => feed.send(e));
  }, [model, hidden, hovered, theme, view.ready]);

  const drag = useRef<{ x: number; y: number; id: number } | null>(null);
  const local = (e: { clientX: number; clientY: number }) => {
    const r = wrap.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (document.activeElement !== el && !e.ctrlKey) {
        setHint(true);
        clearTimeout(hintT.current);
        hintT.current = window.setTimeout(() => setHint(false), 1400);
        return;
      }
      e.preventDefault();
      act((eng) => {
        if (e.shiftKey && !e.ctrlKey) {
          eng.wasm.pan2d(-(e.deltaX || e.deltaY), e.deltaX ? -e.deltaY : 0);
          return;
        }
        const [px, py] = local(e);
        const k = Math.exp(e.deltaY * (e.ctrlKey ? 0.012 : e.deltaMode === 1 ? 0.06 : 0.0022));
        eng.wasm.zoom2d(px, py, k, !e.altKey, true);
      });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  });

  const drawing = usePathDraw((s) => s.id === model.spec.id);
  const lastClick = useRef({ x: 0, y: 0, t: 0 });
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.button !== 1) return;
    const f = frame.current;
    if (drawing && e.button === 0 && f) {
      // Analyze → Draw: each click adds a vertex in data coordinates (the double-click's second press doesn't).
      e.preventDefault();
      wrap.current?.focus({ preventScroll: true });
      const [px, py] = local(e);
      const r = f.rect;
      const c = lastClick.current;
      const again = Math.hypot(px - c.x, py - c.y) < 5 && e.timeStamp - c.t < 500;
      lastClick.current = { x: px, y: py, t: e.timeStamp };
      if (!again && px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h)
        usePathDraw.getState().add([mapFrom(f.xm, px), mapFrom(f.ym, py)]);
      return;
    }
    e.preventDefault();
    wrap.current?.focus({ preventScroll: true });
    (e.target as Element).setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const picking = useRef(false);
  const want = useRef<readonly [number, number] | null>(null);
  const pickAt = (px: number, py: number) => {
    const eng = engine.current;
    if (!eng) return;
    if (picking.current) {
      want.current = [px, py];
      return;
    }
    picking.current = true;
    eng
      .pick(px, py)
      .then((p) => {
        const f = frame.current;
        const snap = p && f ? snapOf(live.current.model, f, p, px, py) : null;
        setCross((c) => (c ? { ...c, snap } : c));
        onHoverSeries?.(snap?.series ?? null);
      })
      .catch(() => {})
      .finally(() => {
        picking.current = false;
        const next = want.current;
        want.current = null;
        if (next) pickAt(next[0], next[1]);
      });
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const f = frame.current;
    if (!f) return;
    const d = drag.current;
    if (d && d.id === e.pointerId) {
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      d.x = e.clientX;
      d.y = e.clientY;
      act((eng) => eng.wasm.pan2d(dx, dy));
    }
    const [px, py] = local(e);
    const r = f.rect;
    if (px < r.x || px > r.x + r.w || py < r.y || py > r.y + r.h) {
      if (cross) setCross(null);
      return;
    }
    setCross((c) => ({ x: px, y: py, snap: c?.snap ?? null }));
    if (!d) pickAt(px, py);
  };
  const onPointerUp = (e: React.PointerEvent) => {
    if (drag.current?.id === e.pointerId) drag.current = null;
  };

  const l = frame.current;
  let readout: React.ReactNode = null;
  if (cross && l) {
    const sx = cross.snap ? cross.snap.x : mapFrom(l.xm, cross.x);
    const sy = cross.snap ? cross.snap.y : mapFrom(l.ym, cross.y);
    const xs = (l.xm.d1 - l.xm.d0) / l.rect.w;
    const ys = (l.ym.d1 - l.ym.d0) / l.rect.h;
    const fmt = (v: number, step: number, log?: string) =>
      formatNumber(v, log === "log" ? Math.abs(v) * step * 2.3 : step);
    const s = cross.snap ? model.series[cross.snap.series] : undefined;
    readout = (
      <div className="pointer-events-none absolute bottom-12 left-1/2 -translate-x-1/2 rounded-md bg-surface-raised/90 px-2 py-1 font-mono text-[11px] whitespace-nowrap text-ink shadow-sm backdrop-blur">
        {cross.snap && s && (
          <span
            className="mr-2 font-sans font-medium"
            style={{ color: model.seriesColor[cross.snap.series] }}
          >
            {s.label}
            {cross.snap.value !== undefined && Number.isFinite(cross.snap.value) && (
              <span className="ml-1 font-mono font-normal text-ink">
                = {formatNumber(Number(cross.snap.value.toPrecision(4)))}
              </span>
            )}
          </span>
        )}
        <span style={{ color: model.axisColor.x }}>{model.spec.axes.x.label}</span> ={" "}
        {fmt(sx, xs, model.scales.x)}
        <span className="mx-1.5 text-ink-muted">·</span>
        <span style={{ color: model.axisColor.y }}>{model.spec.axes.y.label}</span> ={" "}
        {fmt(sy, ys, model.scales.y)}
      </div>
    );
  }
  const marked = cross?.snap && l && (model.series[cross.snap.series]?.kind ?? "") in { line: 1, points: 1 };
  const snapPx = marked && l ? { x: mapTo(l.xm, cross!.snap!.x), y: mapTo(l.ym, cross!.snap!.y) } : null;

  return (
    <div
      ref={wrap}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: a plot viewport is a pointer + keyboard surface
      tabIndex={0}
      role="application"
      data-drawing-path={drawing || undefined}
      aria-label="2D plot. Drag to pan, scroll to zoom at the cursor, alt-scroll zooms y only, period or Home resets."
      className="relative h-full w-full cursor-crosshair touch-none overflow-hidden outline-none select-none focus-visible:ring-1 focus-visible:ring-accent/50"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={() => {
        setCross(null);
        onHoverSeries?.(null);
      }}
      onKeyDown={(e) => {
        if (drawing && (e.key === "Enter" || e.key === "Escape")) {
          e.preventDefault();
          e.stopPropagation();
          const d = usePathDraw.getState();
          if (e.key === "Enter") d.finish();
          else d.cancel();
          return;
        }
        // ⌘/⌥ combos are the app's (panel toggles), as in the 3D view.
        if (e.altKey || e.metaKey) return;
        if (engine.current?.wasm.key(e.code, e.ctrlKey, performance.now())) {
          e.preventDefault();
          touch();
        }
      }}
      onDoubleClick={() => (drawing ? usePathDraw.getState().finish() : home())}
    >
      <canvas key={forceWebGL ? "gl" : "gpu"} ref={canvas} className="absolute inset-0 h-full w-full" />
      <canvas ref={overlay} className="pointer-events-none absolute inset-0 h-full w-full" />
      {cross && l && (
        <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <line
            x1={l.rect.x}
            x2={l.rect.x + l.rect.w}
            y1={snapPx?.y ?? cross.y}
            y2={snapPx?.y ?? cross.y}
            stroke="currentColor"
            className="text-ink-muted"
            strokeWidth={0.75}
            strokeDasharray="3 3"
          />
          <line
            y1={l.rect.y}
            y2={l.rect.y + l.rect.h}
            x1={snapPx?.x ?? cross.x}
            x2={snapPx?.x ?? cross.x}
            stroke="currentColor"
            className="text-ink-muted"
            strokeWidth={0.75}
            strokeDasharray="3 3"
          />
          {snapPx && (
            <circle
              cx={snapPx.x}
              cy={snapPx.y}
              r={5}
              fill="none"
              stroke={model.seriesColor[cross.snap!.series]}
              strokeWidth={2}
            />
          )}
        </svg>
      )}
      {readout}
      {hint && <WheelHint />}
    </div>
  );
}
