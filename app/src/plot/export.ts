import { inDesktop, invoke } from "@/lib/platform";
import type { Look, PlotSpec } from "./contract";
import { type Scales, serializePlot, toPlotJSON } from "./data";
import { drawCanvas, type Prim, toSVG } from "./draw";
import { defaultNav, type Nav, navToArray, PlotEngine, resolveLook, unitBoxRadius } from "./engine";
import { LIGHT, layout2D, type Theme } from "./layout2d";
import { type PlotModel, plotModel } from "./model";
import { toPDF } from "./pdf";
import { useQuality } from "./quality";
import { homeWindow, type Window2D } from "./view2d";

export interface ExportOptions {
  width: number;
  height: number;
  format: "png" | "svg" | "pdf";
  params?: Record<string, number>;
  t?: number;
  scales?: Scales;
  hidden?: Iterable<number>;
  /** 3D camera; defaults to the PlotView's opening view. */
  nav?: Nav;
  /** 2D window in working space; defaults to the data extent. */
  window?: Window2D;
  theme?: Theme;
  /** Draw the spec title on the figure (default true). */
  title?: boolean;
  /** Pixel ratio for PNG and for the 3D raster (default 2). */
  scale?: number;
  forceWebGL?: boolean;
  /** 3D lighting and material; defaults to the plot's own look. */
  look?: Look;
  /** 3D box and grid walls (default true). */
  box?: boolean;
  /** Interpolate heatmaps between samples. */
  smooth?: boolean;
  /** Grid lines on 3D surfaces. */
  wireframe?: boolean;
}

const MIME = { png: "image/png", svg: "image/svg+xml", pdf: "application/pdf" } as const;
/** Height of the title band above a 3D scene. */
const TITLE_BAND = 30;

// Exports share one off-screen engine per backend and take turns on it.
const engines = new Map<boolean, Promise<PlotEngine>>();
let queue: Promise<unknown> = Promise.resolve();
function withEngine<T>(forceWebGL: boolean, f: (e: PlotEngine) => Promise<T>): Promise<T> {
  const run = async () => {
    let p = engines.get(forceWebGL);
    if (!p) {
      p = PlotEngine.create(document.createElement("canvas"), { forceWebGL });
      engines.set(forceWebGL, p);
      p.catch(() => engines.delete(forceWebGL));
    }
    return f(await p);
  };
  const out = queue.then(run, run);
  queue = out.catch(() => {});
  return out;
}

/** The figure through the Rust engine: the scene as pixels, its labels and furniture as prims. */
async function engineFigure(
  m: PlotModel,
  o: Omit<ExportOptions, "format">,
  hidden: Set<number>,
  theme: Theme,
): Promise<Prim[]> {
  const s = o.scale ?? 2;
  const showTitle = o.title !== false;
  const d3 = m.spec.dims === 3;
  const top = d3 && showTitle ? TITLE_BAND : 0;
  const w = o.width;
  const h = o.height - top;
  return withEngine(!!o.forceWebGL, async (eng) => {
    eng.setModel(m, { hidden, hovered: null, theme, title: showTitle && !d3, legend: true });
    eng.resize(w, h, s);
    if (d3) {
      eng.setNav(o.nav ?? defaultNav(unitBoxRadius, w / h));
      eng.setLook(resolveLook(m.spec, o.look));
    } else {
      const win = o.window ?? homeWindow(m);
      eng.wasm.set_window(win.x[0], win.x[1], win.y[0], win.y[1], !!o.window);
    }
    eng.wasm.set_box(o.box !== false);
    eng.wasm.set_smooth(!!o.smooth);
    const q = useQuality.getState();
    eng.wasm.set_quality(true, q.lineWidth, q.lineGlow);
    eng.wasm.set_wireframe(!!o.wireframe);
    const shot = await eng.snapshot(true);
    const labels = eng.overlay().map((p) => (top && p.t === "text" ? { ...p, y: p.y + top } : p));
    const prims: Prim[] = [
      { t: "rect", x: 0, y: 0, w: o.width, h: o.height, fill: theme.bg },
      { t: "image", x: 0, y: top, w, h, iw: shot.width, ih: shot.height, rgba: shot.rgba },
      ...labels,
    ];
    if (top)
      prims.push({
        t: "text",
        x: 16,
        y: 10,
        s: m.spec.title,
        size: 13,
        weight: 600,
        color: theme.ink,
        baseline: "top",
      });
    return prims;
  });
}

function model(spec: PlotSpec, o: Omit<ExportOptions, "format">) {
  const hidden = new Set(o.hidden ?? []);
  return { hidden, m: plotModel(spec, { params: o.params, t: o.t, scales: o.scales, hidden }) };
}

/**
 * The figure as a display list for the vector writers: fully vector in 2D; in 3D the Rust
 * engine's render of the scene under vector labels.
 */
export async function plotPrims(spec: PlotSpec, o: Omit<ExportOptions, "format">): Promise<Prim[]> {
  const { m, hidden } = model(spec, o);
  const theme = o.theme ?? LIGHT;
  if (spec.dims === 2) {
    return layout2D({
      spec,
      series: m.series,
      seriesColor: m.seriesColor,
      axisColor: m.axisColor,
      view: o.window ?? homeWindow(m),
      scales: m.scales,
      width: o.width,
      height: o.height,
      theme,
      hidden,
      title: o.title !== false,
      legend: true,
      background: true,
    }).prims;
  }
  return engineFigure(m, o, hidden, theme);
}

/**
 * Renders a plot off screen to a PNG, SVG or PDF blob. PNG comes from the Rust engine at any
 * size; SVG and PDF are vector for 2D and embed the engine's raster for 3D.
 */
export async function exportPlot(spec: PlotSpec, o: ExportOptions): Promise<Blob> {
  if (o.format !== "png") {
    const prims = await plotPrims(spec, o);
    if (o.format === "svg") return new Blob([toSVG(prims, o.width, o.height)], { type: MIME.svg });
    return new Blob([(await toPDF(prims, o.width, o.height)) as BlobPart], { type: MIME.pdf });
  }
  const { m, hidden } = model(spec, o);
  const prims = await engineFigure(m, o, hidden, o.theme ?? LIGHT);
  const s = o.scale ?? 2;
  const c = document.createElement("canvas");
  c.width = Math.round(o.width * s);
  c.height = Math.round(o.height * s);
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("no 2D canvas");
  ctx.scale(s, s);
  drawCanvas(ctx, prims);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("toBlob failed"))), MIME.png));
}

/**
 * The plot as the JSON the headless renderer takes (`tm-plot render`, the `plot_render` command):
 * the baked spec plus the colors, theme and view the app resolved, so both draw the same figure.
 */
export function engineJSON(
  spec: PlotSpec,
  o: Partial<Omit<ExportOptions, "format" | "width" | "height">> = {},
) {
  const { m, hidden } = model(spec, { width: 0, height: 0, ...o });
  const json = toPlotJSON({ ...spec, series: m.series, build: undefined }, o.params, o.t);
  return serializePlot({
    ...json,
    render: {
      seriesColor: m.seriesColor,
      axisColor: m.axisColor,
      theme: o.theme ?? LIGHT,
      hidden: [...hidden],
      scales: m.scales,
      nav: o.nav ? Array.from(navToArray(o.nav)) : undefined,
      window: o.window,
      title: o.title !== false,
      look: spec.dims === 3 ? resolveLook(spec, o.look) : undefined,
      box: o.box,
      wireframe: !!o.wireframe,
      smooth: !!o.smooth,
    },
  } as typeof json);
}

/** A PNG from the native engine (Metal, DX12 or Vulkan, no webview): desktop shell only. */
export async function renderNative(
  spec: PlotSpec,
  o: Omit<ExportOptions, "format" | "forceWebGL">,
): Promise<Blob> {
  const bytes = await invoke<ArrayBuffer>("plot_render", {
    spec: engineJSON(spec, o),
    width: o.width,
    height: o.height,
    scale: o.scale ?? 2,
  });
  return new Blob([bytes], { type: MIME.png });
}

export async function downloadBlob(blob: Blob, name: string) {
  if (inDesktop) {
    await invoke<string>("save_download", {
      name,
      bytes: Array.from(new Uint8Array(await blob.arrayBuffer())),
    });
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
