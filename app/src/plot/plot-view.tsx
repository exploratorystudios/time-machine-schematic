import { Link } from "@tanstack/react-router";
import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Download, Gauge, Play, Square, Star } from "@/components/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  MenuItem,
  MenuSeparator,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { plotDefById } from "@/research/plots";
import { colorsFor } from "@/symbols/colors";
import type { SymbolId } from "@/symbols/contract";
import { useSymbolHover } from "@/symbols/hover";
import { AnalyzeSection, liveChanged, registerLive, useMarks } from "./analyze-panel";
import type { PlotSpec } from "./contract";
import { EdgeTab, PanelGlyph } from "./controls";
import { type AxisKey, defaultParams, type Extent, type Scales } from "./data";
import { type Backend, type Nav, type ViewName, viewLabel } from "./engine";
import { downloadBlob, exportPlot } from "./export";
import { FormulaStrip } from "./formula-strip";
import { GraphSection } from "./graph-panel";
import { usePlotLook } from "./look";
import { type PlotModel, plotModel } from "./model";
import { optionSummary } from "./options";
import { Outliner, Properties, ProvenanceBadge } from "./panels";
import { registerStepper, usePlaying, usePlotPrefs, withColorPrefs, withUserRanges } from "./prefs";
import { stageTheme, useStage } from "./stage";
import { recordExport, savePlot } from "./store";
import { type Animator, perf } from "./use-engine";
import { View2D, type Window2D } from "./view2d";
import { View3D, type ViewportApi } from "./view3d";
import { adhocKey, stashSpec } from "./workspace/adhoc";
import { encodeParams } from "./workspace/url";

/** What a page can ask of a mounted PlotView (the Plot workspace's inspector and compare mode). */
export interface PlotViewHandle {
  frameAll: () => void;
  snap: (v: ViewName) => void;
  toggleOrtho: () => void;
  /** Renders the plot as it is on screen (camera, window, params, hidden series). */
  render: (format: "png" | "svg" | "pdf") => Promise<Blob>;
  /** Renders, downloads and remembers the file for the gallery. */
  exportAs: (format: "png" | "svg" | "pdf") => Promise<void>;
  /** Saves to the plot library; resolves to the new id. */
  save: () => Promise<number>;
  nav: () => Nav | null;
  setNav: (n: Nav) => void;
  window: () => Window2D | null;
  setWindow: (w: Window2D) => void;
}

const union = (a: Extent, b: Extent): Extent => ({
  x: [Math.min(a.x[0], b.x[0]), Math.max(a.x[1], b.x[1])],
  y: [Math.min(a.y[0], b.y[0]), Math.max(a.y[1], b.y[1])],
  z: [Math.min(a.z[0], b.z[0]), Math.max(a.z[1], b.z[1])],
});

/**
 * A navigable plot of any PlotSpec: 2D (pan, zoom, crosshair) or 3D (Blender navigation, gizmo),
 * with an outliner (T), a properties panel (N), live sliders from `spec.params`, export and save.
 */
export function PlotView({
  spec: specIn,
  height = 460,
  className,
  colors,
  outliner: outlinerDefault,
  properties: propertiesDefault,
  forceWebGL,
  params: paramsProp,
  onParamsChange,
  scales: scalesProp,
  onScalesChange,
  colormap: colormapProp,
  fill,
  noProperties,
  workspaceLink = true,
  handle,
  onNav: onNavProp,
  onWindow,
  headerExtra,
  actionsHost,
  summaryHost,
  onExtent,
  onLibrary,
}: {
  spec: PlotSpec;
  height?: number | string;
  className?: string;
  /** Symbol colors from the surrounding card, so the plot matches its key. Defaults to the spec's own. */
  colors?: Record<SymbolId, string>;
  outliner?: boolean;
  properties?: boolean;
  forceWebGL?: boolean;
  /** Controlled slider values; without them the plot keeps its own. */
  params?: Record<string, number>;
  onParamsChange?: (p: Record<string, number>) => void;
  /** Controlled axis scales. */
  scales?: Scales;
  onScalesChange?: (s: Scales) => void;
  /** Draws every surface and heatmap with this colormap instead of its own. */
  colormap?: string;
  /** Fill the parent (height 100%, no resize grip). */
  fill?: boolean;
  /** No properties panel at all: the page shows the controls itself. */
  noProperties?: boolean;
  /**
   * The "Open in Plot workspace" header button. On by default; it points at `/plot?id=<spec.id>`
   * with the current slider values (plots outside the research registry are handed over for the
   * session). Pass a library key to point somewhere else, or false to hide it.
   */
  workspaceLink?: boolean | string;
  handle?: React.Ref<PlotViewHandle>;
  onNav?: (n: Nav) => void;
  onWindow?: (w: Window2D) => void;
  /** Extra header buttons, before the export menu. */
  headerExtra?: React.ReactNode;
  /**
   * The page's own toolbar: the option summary and the plot's buttons go there instead of a second
   * header row (the page shows the title). Ignored while maximized, when the plot has its own row.
   */
  actionsHost?: HTMLElement | null;
  /** Where the option summary goes when hosted ("1 · Single chamber · ..."). */
  summaryHost?: HTMLElement | null;
  /** What is drawn now, for the page's range boxes. */
  onExtent?: (e: Extent) => void;
  /** Reopens the page's library: a maximized plot shows a tab for it on its left edge. */
  onLibrary?: () => void;
}) {
  const { prefs, patch: patchPrefs } = usePlotPrefs(specIn.id);
  // The user's axis ranges from the Graph section are part of the spec everything below sees.
  const spec = useMemo(() => withUserRanges(specIn, prefs.range), [specIn, prefs.range]);
  const colormap = colormapProp ?? prefs.colormap;
  const { look } = usePlotLook(spec);
  const marks = useMarks(spec.id);
  const root = useRef<HTMLDivElement>(null);
  const [paramsLocal, setParamsLocal] = useState(() => defaultParams(spec.params));
  const params = paramsProp ?? paramsLocal;
  const setParams = (p: Record<string, number>) => {
    onParamsChange?.(p);
    if (!paramsProp) setParamsLocal(p);
  };
  const [t, setT] = useState(0);
  const playing = usePlaying((s) => s.on[spec.id]) ?? !!spec.animate;
  const togglePlay = () => usePlaying.getState().set(spec.id, !playing);
  const speed = prefs.speed ?? 1;
  const [hiddenSet, setHidden] = useState<Set<number>>(() => new Set());
  const [solo, setSolo] = useState<number | null>(null);
  const [scalesLocal, setScalesLocal] = useState<Scales>({});
  const scales = scalesProp ?? scalesLocal;
  const setScales = (s: Scales) => {
    onScalesChange?.(s);
    if (!scalesProp) setScalesLocal(s);
  };
  const [hoverLocal, setHoverLocal] = useState<number | null>(null);
  const [showOutliner, setShowOutliner] = useState(outlinerDefault ?? true);
  const [showPropsState, setShowProps] = useState(
    propertiesDefault ?? !!(spec.params?.length || spec.animate),
  );
  const [maximized, setMaximized] = useState(false);
  // The workspace's inspector is hidden under a maximized plot, so the plot shows its own panel.
  const hasProps = !noProperties || maximized;
  const showProps = showPropsState && hasProps;
  const background = useStage((s) => s.background);
  const theme = stageTheme(background);
  const stageBox = useStage((s) => s.box);
  const surfaceGrid = useStage((s) => s.surfaceGrid);
  const [backend, setBackend] = useState<Backend | "failed" | null>(null);
  const [navText, setNavText] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [h, setH] = useState<number | string>(() => {
    const saved = Number(localStorage.getItem(`tm-plot-h:${spec.id}`));
    return saved > 0 ? saved : height;
  });
  const navRef = useRef<Nav | null>(null);
  const windowRef = useRef<Window2D | null>(null);
  const api = useRef<ViewportApi>(null);
  const symHover = useSymbolHover((s) => s.id);
  const setSym = useSymbolHover((s) => s.set);

  // Narrow plots open with the outliner tucked away unless asked for.
  useLayoutEffect(() => {
    if (outlinerDefault == null && (root.current?.clientWidth ?? 1000) < 720) setShowOutliner(false);
    if (propertiesDefault == null && (root.current?.clientWidth ?? 1000) < 560) setShowProps(false);
  }, [outlinerDefault, propertiesDefault]);

  const hidden = useMemo(() => {
    if (solo == null) return hiddenSet;
    return new Set(
      Array.from({ length: 256 }, (_, i) => i)
        .filter((i) => i !== solo)
        .concat([...hiddenSet]),
    );
  }, [hiddenSet, solo]);

  const symbolColors = useMemo(() => colors ?? colorsFor(spec), [colors, spec]);

  // The clock lives in a ref and is advanced by the viewport's own frame loop (`animator`), so a
  // running animation never re-renders this tree. `t` is the time React last drew: paused, reset.
  const clock = useRef({ t: 0, last: 0 });
  // While animating, the extent only grows, so axes don't jump every frame.
  const ext = useRef<{ key: string; extent: Extent } | null>(null);
  const build = (tt: number): PlotModel => {
    const t0 = performance.now();
    const m = plotModel(spec, { params, t: tt, scales, hidden, symbolColors });
    perf.build += (performance.now() - t0 - perf.build) * 0.1;
    m.series = withColorPrefs(m.series, colormap, prefs.cRange);
    if (marks.length) {
      m.series = [...m.series, ...marks];
      m.seriesColor = [...m.seriesColor, ...marks.map((s) => ("color" in s && s.color) || "#f5c542")];
    }
    const key = JSON.stringify([spec.id, params, scales, [...hidden]]);
    // A window that follows time (axisRange) has to move, so it never grows-only.
    if (spec.animate && !spec.axisRange && ext.current?.key === key)
      m.extent = union(ext.current.extent, m.extent);
    ext.current = { key, extent: m.extent };
    return m;
  };
  const buildRef = useRef(build);
  buildRef.current = build;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `build` reads these; `t` re-runs it when the clock is set
  const model: PlotModel = useMemo(
    () => build(clock.current.t),
    [spec, params, t, scales, hidden, symbolColors, colormap, prefs.cRange, marks],
  );
  const extentKey = JSON.stringify(model.extent);
  // biome-ignore lint/correctness/useExhaustiveDependencies: report when the drawn extent changes
  useEffect(() => onExtent?.(model.extent), [extentKey]);
  const animator = useRef<Animator | null>(null);
  const speedRef = useRef(speed);
  speedRef.current = speed;
  animator.current =
    spec.animate && playing
      ? {
          step: (now) => {
            const c = clock.current;
            c.t += (c.last ? Math.min(100, now - c.last) : 0) * 0.001 * speedRef.current;
            c.last = now;
            return buildRef.current(c.t);
          },
        }
      : null;
  // Pausing hands the clock back to React, so the still frame is the one on screen.
  useEffect(() => {
    clock.current.last = 0;
    if (!playing) setT(clock.current.t);
  }, [playing]);
  // The Graph section's step buttons, here or in the workspace inspector: pause, move one frame.
  useEffect(
    () =>
      registerStepper(spec.id, (frames) => {
        usePlaying.getState().set(spec.id, false);
        const c = clock.current;
        c.t = Math.max(0, c.t + (frames / 30) * speedRef.current);
        c.last = 0;
        setT(c.t);
      }),
    [spec.id],
  );
  // What the Analyze section reads: the series on screen now, the 2D window, a finer re-evaluation.
  const liveRef = useRef({ params, scales, hidden, symbolColors });
  liveRef.current = { params, scales, hidden, symbolColors };
  useEffect(
    () =>
      registerLive(spec.id, {
        model: () => buildRef.current(clock.current.t),
        window: () => (spec.dims === 2 ? windowRef.current : null),
        evalAt: (patch) => {
          const l = liveRef.current;
          return plotModel(spec, {
            params: { ...l.params, ...patch },
            t: clock.current.t,
            scales: l.scales,
            hidden: l.hidden,
            symbolColors: l.symbolColors,
          }).series;
        },
      }),
    [spec],
  );
  const seriesKey = model.series.map((s) => `${s.kind}:${s.label}`).join("|");
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-announce when the drawn series change
  useEffect(liveChanged, [seriesKey, params]);
  const resetTime = () => {
    clock.current.t = 0;
    clock.current.last = 0;
    setT(0);
    ext.current = null;
  };

  const symHovered = useMemo(() => {
    if (!symHover) return null;
    const i = model.series.findIndex((s) => "sym" in s && s.sym === symHover);
    return i >= 0 ? i : null;
  }, [symHover, model.series]);
  const hovered = hoverLocal ?? symHovered;

  // What is on screen, with the color overrides baked in for the exporter and the store.
  const shown = (): PlotSpec =>
    colormap || prefs.cRange
      ? {
          ...spec,
          series: withColorPrefs(spec.series, colormap, prefs.cRange),
          build: spec.build && ((p, tt) => withColorPrefs(spec.build!(p, tt), colormap, prefs.cRange)),
        }
      : spec;
  const renderBlob = (format: "png" | "svg" | "pdf") => {
    const r = root.current?.querySelector("[role=application]")?.getBoundingClientRect();
    return exportPlot(shown(), {
      width: Math.round(Math.max(480, r?.width ?? 800)),
      height: Math.round(Math.max(320, r?.height ?? 500)),
      format,
      params,
      t: clock.current.t,
      scales,
      hidden,
      nav: navRef.current ?? undefined,
      window: windowRef.current ?? undefined,
      forceWebGL,
      look,
      theme,
      box: stageBox,
      wireframe: surfaceGrid,
      smooth: !!prefs.smooth,
    });
  };
  const doExport = async (format: "png" | "svg" | "pdf") => {
    setBusy(format);
    try {
      const blob = await renderBlob(format);
      await downloadBlob(blob, `${spec.id}.${format}`);
      await recordExport(spec, format, blob).catch(() => undefined);
    } catch (e) {
      console.error("export failed", e);
    } finally {
      setBusy(null);
    }
  };
  const doSave = async () => {
    setBusy("save");
    try {
      return await savePlot(shown(), { params, t: clock.current.t, look });
    } finally {
      setBusy(null);
    }
  };

  useImperativeHandle(handle, () => ({
    frameAll: () => api.current?.frameAll(),
    snap: (v) => api.current?.snap?.(v),
    toggleOrtho: () => api.current?.toggleOrtho(),
    render: renderBlob,
    exportAs: doExport,
    save: doSave,
    nav: () => navRef.current,
    setNav: (n) => {
      api.current?.setNav?.(n);
      setNavText(viewLabel(n));
    },
    window: () => windowRef.current,
    setWindow: (w) => api.current?.setWindow?.(w),
  }));

  // Research plots link by id; anything else is handed to the workspace for this session.
  const link =
    workspaceLink === false
      ? null
      : typeof workspaceLink === "string"
        ? workspaceLink
        : plotDefById.has(spec.id) && spec.provenance === "computed-from-austins-model"
          ? spec.id
          : adhocKey(spec.id);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).closest("input,select,textarea")) return;
    if ((e.ctrlKey || e.metaKey) && e.code === "Space") {
      e.preventDefault();
      setMaximized((v) => !v);
      return;
    }
    if (e.key === "Escape" && maximized) {
      e.preventDefault();
      setMaximized(false);
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if ((e.key === "n" || e.key === "N") && hasProps) {
      e.preventDefault();
      setShowProps((v) => !v);
    } else if (e.key === "t" || e.key === "T") {
      e.preventDefault();
      setShowOutliner((v) => !v);
    } else if (e.code === "Space" && spec.animate) {
      e.preventDefault();
      togglePlay();
    }
  };

  const onNav = (n: Nav) => {
    const s = viewLabel(n);
    setNavText((p) => (p === s ? p : s));
    onNavProp?.(n);
  };

  const hosted = !!actionsHost && !maximized;
  const summaryText = optionSummary(spec.params, params);
  const summary = summaryText ? (
    <span
      className="min-w-0 shrink-[2] truncate text-[13px] text-ink-muted"
      title={summaryText}
      data-option-summary
    >
      {summaryText}
    </span>
  ) : null;
  const outlinerToggle =
    outlinerDefault === false && !showOutliner ? null : (
      <HeaderButton
        active={showOutliner}
        title="Outliner: show, hide and solo series (T)"
        onClick={() => setShowOutliner((v) => !v)}
      >
        <OutlinerIcon />
      </HeaderButton>
    );
  const actions = (
    <>
      {hosted && outlinerToggle}
      {spec.animate && (
        <HeaderButton
          active={playing}
          title={playing ? "Pause (space)" : "Play (space)"}
          onClick={togglePlay}
        >
          {playing ? <Square /> : <Play />}
        </HeaderButton>
      )}
      <HeaderButton title="Frame all (. or Home)" onClick={() => api.current?.frameAll()}>
        <FrameIcon />
      </HeaderButton>
      {headerExtra}
      {link && (
        <Link
          to="/plot"
          search={{ id: link, p: encodeParams(params, spec.params) }}
          onClick={() => link.startsWith("adhoc:") && stashSpec(spec)}
          title="Open in Plot workspace"
          aria-label="Open in Plot workspace"
          className={HB}
        >
          <Gauge />
        </Link>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <button type="button" title="Export or save" aria-label="Export or save" className={HB}>
              <Download />
            </button>
          }
        />
        <DropdownMenuContent align="end">
          {(["png", "svg", "pdf"] as const).map((f) => (
            <MenuItem key={f} onClick={() => void doExport(f)} disabled={busy != null}>
              Export {f.toUpperCase()}
              {spec.dims === 3 && f !== "png" ? (
                <span className="ml-auto pl-4 text-[10px] opacity-60">vector labels</span>
              ) : null}
            </MenuItem>
          ))}
          <MenuSeparator />
          <MenuItem icon={<Star />} onClick={() => void doSave()} disabled={busy != null}>
            Save to plot library
          </MenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <HeaderButton
        active={maximized}
        shortcut="plot-maximize"
        title={maximized ? "Restore (Ctrl+Space or Esc)" : "Maximize (Ctrl+Space)"}
        onClick={() => setMaximized((v) => !v)}
      >
        {maximized ? <RestoreIcon /> : <MaximizeIcon />}
      </HeaderButton>
      {hasProps && (
        <HeaderButton
          active={showProps}
          shortcut="plot-properties"
          title={showProps ? "Hide properties (N)" : "Show properties (N)"}
          onClick={() => setShowProps((v) => !v)}
        >
          <PanelGlyph side="right" open={showProps} />
        </HeaderButton>
      )}
    </>
  );

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: panel shortcuts (N, T, space) for the plot
    <div
      ref={root}
      onKeyDown={onKeyDown}
      className={cn(
        "tm-plot @container relative flex min-h-0 flex-col overflow-hidden rounded-card border border-line bg-surface-raised",
        // Below the title bar, so the window's controls and drag band stay usable.
        maximized && "fixed inset-x-0 top-(--titlebar-h) bottom-0 z-50 rounded-none border-0",
        className,
      )}
      data-plot-maximized={maximized || undefined}
      style={{ height: maximized ? "auto" : fill ? "100%" : h }}
    >
      {hosted ? (
        <>
          {summaryHost && summary && createPortal(summary, summaryHost)}
          {createPortal(actions, actionsHost)}
        </>
      ) : (
        <div className="flex h-11 shrink-0 items-center gap-1 border-b border-line px-1.5 text-sm">
          {outlinerToggle}
          <span className="min-w-0 shrink truncate font-semibold text-ink" title={spec.title}>
            {spec.title}
          </span>
          {(spec.provenance || spec.byUser) && (
            <span className="hidden shrink-0 @lg:inline-flex">
              <ProvenanceBadge p={spec.provenance ?? "user"} />
            </span>
          )}
          {summary}
          <span className="ml-auto" />
          {actions}
        </div>
      )}
      <FormulaStrip spec={spec} colors={model.symbolColors} />
      <div className="relative flex min-h-0 flex-1">
        {maximized && onLibrary && (
          <EdgeTab
            side="left"
            label="Library"
            hint="Restore and show the library"
            onClick={() => {
              setMaximized(false);
              onLibrary();
            }}
          />
        )}
        {showOutliner && (
          <Outliner
            model={model}
            hidden={hidden}
            solo={solo}
            hovered={hovered}
            onHover={setHoverLocal}
            onToggle={(i) =>
              setHidden((h) => {
                const n = new Set(h);
                if (n.has(i)) n.delete(i);
                else n.add(i);
                return n;
              })
            }
            onSolo={(i) => setSolo((s) => (s === i ? null : i))}
          />
        )}
        <div className="relative min-w-0 flex-1">
          {spec.dims === 3 ? (
            <View3D
              model={model}
              hidden={hidden}
              hovered={hovered}
              theme={theme}
              navRef={navRef}
              apiRef={api}
              onNav={onNav}
              onBackend={setBackend}
              forceWebGL={forceWebGL}
              look={look}
              animator={animator}
              smooth={!!prefs.smooth}
            />
          ) : (
            <View2D
              model={model}
              hidden={hidden}
              hovered={hovered}
              theme={theme}
              windowRef={windowRef}
              apiRef={api}
              animator={animator}
              smooth={!!prefs.smooth}
              onWindow={onWindow}
              onHoverSeries={(i) => {
                setHoverLocal(i);
                const s = i == null ? undefined : model.series[i];
                setSym(s && "sym" in s && s.sym ? s.sym : null);
              }}
            />
          )}
          {spec.dims === 3 && (
            <div
              className="pointer-events-none absolute top-2 left-2 z-[1] flex items-center gap-2 rounded-control bg-surface-raised/80 px-2 py-1 font-mono text-[11px] whitespace-nowrap text-ink-muted backdrop-blur"
              data-readout
            >
              <span>{navText || "User Perspective"}</span>
              {backend && <span aria-hidden="true">·</span>}
              {backend && (
                <span className={cn(backend === "failed" && "text-bad")} title="Renderer backend">
                  {backend === "failed" ? "no GPU" : backend}
                  {backend !== "failed" && <FrameStats />}
                </span>
              )}
            </div>
          )}
          {busy && (
            <div className="pointer-events-none absolute bottom-2 left-2 rounded bg-surface-raised/90 px-2 py-0.5 text-[11px] text-ink-muted">
              {busy === "save" ? "Saving…" : `Exporting ${busy.toUpperCase()}…`}
            </div>
          )}
        </div>
        {maximized && hasProps && !showProps && (
          <EdgeTab
            side="right"
            label="Properties"
            hint="Show properties (N)"
            onClick={() => setShowProps(true)}
          />
        )}
        {showProps && (
          <Properties
            spec={spec}
            model={model}
            params={params}
            onParam={(id, v) => setParams({ ...params, [id]: v })}
            onResetParams={() => setParams(defaultParams(spec.params))}
            graph={
              <GraphSection
                spec={spec}
                panel
                params={params}
                onParam={(id, v) => setParams({ ...params, [id]: v })}
                scales={scales}
                onScale={(k: AxisKey, sc) => setScales({ ...scales, [k]: sc })}
                extent={model.extent}
                axisColor={model.axisColor}
                colormap={colormap}
                onColormap={(c) => patchPrefs({ colormap: c })}
                clock={<ClockReadout clock={clock} />}
                onResetTime={resetTime}
              />
            }
            extra={<AnalyzeSection spec={spec} panel />}
          />
        )}
      </div>
      {!maximized && !fill && (
        <ResizeHandle
          onResize={(px) => setH(px)}
          onDone={(px) => localStorage.setItem(`tm-plot-h:${spec.id}`, String(px))}
          onReset={() => {
            localStorage.removeItem(`tm-plot-h:${spec.id}`);
            setH(height);
          }}
          root={root}
        />
      )}
    </div>
  );
}

const HB =
  "grid size-9 shrink-0 place-items-center rounded-control text-ink-muted hover:bg-ink/8 hover:text-ink data-[active=true]:bg-ink/8 data-[active=true]:text-ink [&_svg]:size-[18px]";
function HeaderButton({
  active,
  title,
  onClick,
  shortcut,
  children,
}: {
  active?: boolean;
  /** Lets an app-wide shortcut find this button. */
  shortcut?: string;
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      data-active={active}
      data-shortcut={shortcut}
      onClick={onClick}
      className={HB}
    >
      {children}
    </button>
  );
}
const OutlinerIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M2 3.5h2M6.5 3.5H14M4 8h2M8.5 8H14M4 12.5h2M8.5 12.5H14M3 3.5v9" />
  </svg>
);
const FrameIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M2 5V2h3M11 2h3v3M14 11v3h-3M5 14H2v-3" />
    <circle cx="8" cy="8" r="2" />
  </svg>
);

/** Drag the bottom edge to set the plot height; double-click resets it. */
function ResizeHandle({
  root,
  onResize,
  onDone,
  onReset,
}: {
  root: React.RefObject<HTMLDivElement | null>;
  onResize: (px: number) => void;
  onDone: (px: number) => void;
  onReset: () => void;
}) {
  const onPointerDown = (e: React.PointerEvent) => {
    const el = root.current;
    if (!el) return;
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const top = el.getBoundingClientRect().top;
    let px = el.offsetHeight;
    const move = (ev: PointerEvent) => {
      px = Math.round(Math.min(Math.max(280, ev.clientY - top), window.innerHeight * 3));
      onResize(px);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      onDone(px);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: pointer-only resize grip, double-click resets
    <div
      title="Drag to resize, double-click to reset"
      onPointerDown={onPointerDown}
      onDoubleClick={onReset}
      className="group absolute inset-x-0 bottom-0 z-10 flex h-2.5 cursor-ns-resize items-end justify-center"
    >
      <span className="mb-0.5 h-1 w-10 rounded-full bg-ink/15 transition-colors group-hover:bg-ink/40" />
    </div>
  );
}

const MaximizeIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M9.5 2H14v4.5M6.5 14H2V9.5M14 2 9.5 6.5M2 14l4.5-4.5" />
  </svg>
);
const RestoreIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M14 6.5H9.5V2M2 9.5h4.5V14M9.5 6.5 14 2M6.5 9.5 2 14" />
  </svg>
);

/** Frames per second and the cost of a frame (math, then draw), refreshed twice a second. */
function FrameStats() {
  const [text, setText] = useState("");
  useEffect(() => {
    const id = setInterval(() => {
      if (!perf.frame) return;
      const idle = performance.now() - perf.last > 600;
      setText(
        idle
          ? ""
          : ` · ${Math.round(1000 / perf.frame)} fps · math ${perf.build.toFixed(1)} + draw ${perf.draw.toFixed(1)} ms`,
      );
    }, 500);
    return () => clearInterval(id);
  }, []);
  return <span title="Frames per second; time to compute the series and to draw one frame">{text}</span>;
}

/** The animation time, read from the clock ten times a second instead of re-rendering the plot. */
function ClockReadout({ clock }: { clock: React.RefObject<{ t: number }> }) {
  const [t, setT] = useState(clock.current.t);
  useEffect(() => {
    const id = setInterval(() => setT(clock.current.t), 100);
    return () => clearInterval(id);
  }, [clock]);
  return <span className="font-mono text-[11px] text-ink tabular-nums">t = {t.toFixed(2)} s</span>;
}
