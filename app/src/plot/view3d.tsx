import { useEffect, useImperativeHandle, useRef, useState } from "react";
import type { Look } from "./contract";
import { drawCanvas } from "./draw";
import {
  type Backend,
  defaultNav,
  type Nav,
  type Pick,
  type PlotEngine,
  resolveLook,
  sameNav,
  unitBoxRadius,
  type ViewName,
} from "./engine";
import { Gizmo } from "./gizmo";
import type { Theme } from "./layout2d";
import type { PlotModel } from "./model";
import { formatNumber } from "./scale";
import { useStage } from "./stage";
import { type Animator, useEngine, useModelFeed } from "./use-engine";

export interface ViewportApi {
  frameAll: () => void;
  toggleOrtho: () => void;
  snap?: (v: ViewName) => void;
  /** Sets the 3D camera without reporting it through onNav (linked views). */
  setNav?: (n: Nav) => void;
  /** Sets the 2D window without reporting it through onWindow (linked views). */
  setWindow?: (w: { x: [number, number]; y: [number, number] }) => void;
}

/** A 3D viewport on the Rust engine: the camera, navigation and drawing all happen in wasm. */
export function View3D({
  model,
  hidden,
  hovered,
  theme,
  navRef,
  apiRef,
  onNav,
  onBackend,
  forceWebGL,
  look,
  animator,
  smooth,
}: {
  model: PlotModel;
  hidden: Set<number>;
  hovered: number | null;
  theme: Theme;
  navRef: React.RefObject<Nav | null>;
  apiRef?: React.Ref<ViewportApi>;
  onNav?: (n: Nav) => void;
  onBackend?: (b: Backend | "failed") => void;
  forceWebGL?: boolean;
  /** Lighting and material; defaults to the plot's own look. Changing it only updates uniforms. */
  look?: Look;
  /** Moves an animated plot in time from the engine's own frame loop. */
  animator?: React.RefObject<Animator | null>;
  /** Interpolate heatmaps between samples. */
  smooth?: boolean;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const [nav, setNavState] = useState<Nav | null>(navRef.current);
  const wire = useStage((s) => s.surfaceGrid);
  const box = useStage((s) => s.box);
  const setStage = useStage((s) => s.set);
  const setWire = (f: (v: boolean) => boolean) =>
    setStage({ surfaceGrid: f(useStage.getState().surfaceGrid) });
  const toggleBox = () => setStage({ box: !useStage.getState().box });
  const [contours, setContours] = useState(false);
  const [spin, setSpin] = useState(false);
  const viewStep = useRef(0);
  const [tip, setTip] = useState<{ pick: Pick; x: number; y: number } | null>(null);
  const feed = useModelFeed({ model, hidden, hovered, theme, animator });
  const live = useRef({ model, onNav });
  live.current = { model: feed.shown.current, onNav };

  const view = useEngine({
    wrap,
    canvas,
    forceWebGL,
    onBackend,
    onBeforeFrame: (eng, now) => {
      const moved = feed.beforeFrame(eng, now);
      if (moved) live.current.model = feed.shown.current;
      return moved;
    },
    onReady: (eng) => {
      if (navRef.current) eng.setNav(navRef.current);
    },
    onFrame: (eng, size) => {
      const n = eng.nav();
      if (!navRef.current || !sameNav(n, navRef.current)) {
        navRef.current = n;
        setNavState(n);
        live.current.onNav?.(n);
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
  const now = () => performance.now();
  const act = (f: (e: PlotEngine) => void) => {
    const e = engine.current;
    if (!e) return;
    f(e);
    touch();
  };

  useImperativeHandle(apiRef, () => ({
    frameAll: () => act((e) => e.wasm.frame_all(now())),
    toggleOrtho: () => act((e) => e.wasm.toggle_ortho()),
    snap: (v) => act((e) => e.snap(v, now())),
    setNav: (n) => {
      // Recorded first, so the next frame sees no change and stays quiet.
      navRef.current = n;
      setNavState(n);
      act((e) => e.setNav(n));
    },
  }));

  // Data, styles and theme. Buffers that did not change are not sent again.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `view.ready` re-applies it to a new engine
  useEffect(() => {
    act((e) => e.wasm.set_smooth(!!smooth));
  }, [smooth, view.ready]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `view.ready` re-runs this once the engine exists
  useEffect(() => {
    act((e) => feed.send(e));
  }, [model, hidden, hovered, theme, view.ready]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `view.ready` re-applies the toggles to a new engine
  useEffect(() => {
    act((e) => {
      e.wasm.set_wireframe(wire);
      e.wasm.set_contours(contours ? 12 : 0);
      e.wasm.set_box(box);
    });
  }, [wire, contours, box, view.ready]);

  // Auto-rotate: a slow turntable around the vertical axis; any drag stops it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `act` reads the live engine
  useEffect(() => {
    if (!spin) return;
    let raf = 0;
    let last = performance.now();
    const step = (t: number) => {
      const dt = Math.min(50, t - last);
      last = t;
      act((e) => e.wasm.orbit(dt * 0.04, 0));
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [spin, view.ready]);
  const home = () =>
    act((e) => {
      const r = wrap.current;
      const aspect = r?.clientHeight ? r.clientWidth / r.clientHeight : 1;
      const from = e.nav();
      e.setNav({ ...defaultNav(unitBoxRadius, aspect), ortho: from.ortho });
    });
  const CYCLE: ViewName[] = ["front", "right", "back", "left", "top"];
  const nextView = () => {
    const v = CYCLE[viewStep.current++ % CYCLE.length]!;
    act((e) => e.snap(v, now()));
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: `view.ready` re-applies the look to a new engine
  useEffect(() => {
    act((e) => e.setLook(resolveLook(model.spec, look)));
  }, [look, model.spec, view.ready]);

  // Pointer navigation: drag orbits, shift-drag pans, ctrl-drag zooms, wheel zooms to the cursor.
  const drag = useRef<{ x: number; y: number; mode: "orbit" | "pan" | "zoom"; id: number } | null>(null);
  const idle = useRef(0);
  const [hint, setHint] = useState(false);
  const hintT = useRef(0);
  const coarse = (on: boolean) => act((e) => e.wasm.set_coarse(on));
  const settle = () => {
    clearTimeout(idle.current);
    idle.current = window.setTimeout(() => coarse(false), 180);
  };
  const local = (e: { clientX: number; clientY: number }) => {
    const r = wrap.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.button !== 1) return;
    setSpin(false);
    e.preventDefault();
    wrap.current?.focus({ preventScroll: true });
    (e.target as Element).setPointerCapture(e.pointerId);
    const mode = e.shiftKey ? "pan" : e.ctrlKey || e.metaKey ? "zoom" : "orbit";
    drag.current = { x: e.clientX, y: e.clientY, mode, id: e.pointerId };
    setTip(null);
    coarse(true);
  };
  const picking = useRef(false);
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) {
      // Hover: ask the id buffer what is under the cursor, one question at a time.
      const eng = engine.current;
      if (!eng || picking.current || e.buttons) return;
      const p = local(e);
      picking.current = true;
      eng
        .pick(p.x, p.y)
        .then((pick) => setTip(pick ? { pick, x: p.x, y: p.y } : null))
        .catch(() => {})
        .finally(() => {
          picking.current = false;
        });
      return;
    }
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    d.x = e.clientX;
    d.y = e.clientY;
    act((eng) => {
      if (d.mode === "orbit") eng.wasm.orbit(dx, dy);
      else if (d.mode === "pan") eng.wasm.pan(dx, dy);
      else eng.wasm.zoom(Math.exp(dy * 0.006), 0, 0);
    });
  };
  const onPointerUp = (e: React.PointerEvent) => {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null;
    settle();
  };

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      // Page scroll passes through until the viewport is clicked (focused); pinch always zooms.
      if (document.activeElement !== el && !e.ctrlKey) {
        setHint(true);
        clearTimeout(hintT.current);
        hintT.current = window.setTimeout(() => setHint(false), 1400);
        return;
      }
      e.preventDefault();
      coarse(true);
      settle();
      const r = el.getBoundingClientRect();
      act((eng) => {
        if (e.shiftKey && !e.ctrlKey) {
          eng.wasm.pan(-e.deltaX || -e.deltaY, e.deltaX ? -e.deltaY : 0);
          return;
        }
        const k = e.ctrlKey ? 0.012 : e.deltaMode === 1 ? 0.06 : 0.0022;
        const ndcX = ((e.clientX - r.left) / r.width) * 2 - 1;
        const ndcY = -(((e.clientY - r.top) / r.height) * 2 - 1);
        eng.wasm.zoom(Math.exp(e.deltaY * k), ndcX, ndcY);
      });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  });

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.altKey || e.metaKey) return;
    const eng = engine.current;
    if (!eng) return;
    let used = eng.wasm.key(e.code, e.ctrlKey, now());
    if (!used && !e.ctrlKey && e.shiftKey && e.code === "KeyZ") {
      setWire((v) => !v);
      used = true;
    } else if (!used && !e.ctrlKey && e.shiftKey && e.code === "KeyC") {
      setContours((v) => !v);
      used = true;
    } else if (!used && !e.ctrlKey && e.shiftKey && e.code === "KeyB") {
      toggleBox();
      used = true;
    } else if (!used && !e.ctrlKey && !e.shiftKey && e.code === "KeyR") {
      setSpin((v) => !v);
      used = true;
    }
    if (!used) return;
    e.preventDefault();
    e.stopPropagation();
    touch();
  };

  const picked = tip && model.series[tip.pick.series];
  return (
    <div
      ref={wrap}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: a 3D viewport is a pointer + keyboard surface
      tabIndex={0}
      role="application"
      aria-label="3D plot viewport. Drag to orbit, shift-drag to pan, scroll to zoom, numpad 1 3 7 for views, 5 for ortho, period to frame, shift Z for surface grid, shift C for contours, shift B for shape only, R to auto-rotate."
      className="relative h-full w-full touch-none overflow-hidden outline-none select-none focus-visible:ring-1 focus-visible:ring-accent/50"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={() => setTip(null)}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => e.preventDefault()}
      onAuxClick={(e) => e.preventDefault()}
    >
      <canvas key={forceWebGL ? "gl" : "gpu"} ref={canvas} className="absolute inset-0 h-full w-full" />
      <canvas ref={overlay} className="pointer-events-none absolute inset-0 h-full w-full" />
      {tip && picked && (
        <div
          className="pointer-events-none absolute z-10 rounded-md bg-surface-raised/90 px-2 py-1 font-mono text-[11px] whitespace-nowrap text-ink shadow-sm backdrop-blur"
          style={{ left: Math.max(4, tip.x + 14), top: Math.max(4, tip.y - 30) }}
        >
          <span className="font-sans font-medium" style={{ color: model.seriesColor[tip.pick.series] }}>
            {picked.label}
          </span>
          <PickValue model={model} pick={tip.pick} />
        </div>
      )}
      {hint && <WheelHint />}
      {nav && (
        <Gizmo
          nav={nav}
          axisColor={model.axisColor}
          onSnap={(v) => act((e) => e.snap(v, now()))}
          onOrbit={(dx, dy) => act((e) => e.wasm.orbit(dx, dy))}
          onPan={(dx, dy) => act((e) => e.wasm.pan(dx, dy))}
          onZoom={(dy) => act((e) => e.wasm.zoom(Math.exp(dy * 0.008), 0, 0))}
          onToggleOrtho={() => act((e) => e.wasm.toggle_ortho())}
          onFrame={() => act((e) => e.wasm.frame_all(now()))}
          onDragState={(on) => (on ? coarse(true) : settle())}
          wireframe={wire}
          onWireframe={() => setWire((v) => !v)}
          contours={contours}
          onContours={() => setContours((v) => !v)}
          autoRotate={spin}
          onAutoRotate={() => setSpin((v) => !v)}
          onHome={home}
          onNextView={nextView}
          box={box}
          onBox={toggleBox}
        />
      )}
    </div>
  );
}

/** The data under a pick: a point's coordinates, a surface cell's position and height. */
function PickValue({ model, pick }: { model: PlotModel; pick: Pick }) {
  const s = model.series[pick.series];
  if (!s) return null;
  const k = pick.element;
  let v: [number, number, number | undefined] | null = null;
  if (s.kind === "points" || s.kind === "line") v = [s.x[k]!, s.y[k]!, s.z?.[k]];
  else if (s.kind === "surface" || s.kind === "heatmap") {
    const i = k % s.nx;
    const j = Math.floor(k / s.nx);
    v = [
      s.x[0] + ((s.x[1] - s.x[0]) * i) / Math.max(1, s.nx - 1),
      s.y[0] + ((s.y[1] - s.y[0]) * j) / Math.max(1, s.ny - 1),
      (s.kind === "surface" ? s.z : s.v)[k],
    ];
  }
  if (!v) return null;
  const ax = model.spec.axes;
  const parts: [string, number | undefined, string | undefined][] = [
    [ax.x.label, v[0], model.axisColor.x],
    [ax.y.label, v[1], model.axisColor.y],
    [s.kind === "heatmap" ? s.label : (ax.z?.label ?? "z"), v[2], model.axisColor.z],
  ];
  return (
    <>
      {parts.map(
        ([label, value, color]) =>
          value !== undefined &&
          Number.isFinite(value) && (
            <span key={label} className="ml-2">
              <span style={{ color }}>{label}</span> = {formatNumber(Number(value.toPrecision(4)))}
            </span>
          ),
      )}
    </>
  );
}

export function WheelHint() {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
      <span className="rounded-full bg-surface-raised/90 px-2.5 py-1 text-[11px] text-ink-muted shadow-sm backdrop-blur">
        Click the plot, then scroll to zoom (or pinch)
      </span>
    </div>
  );
}
