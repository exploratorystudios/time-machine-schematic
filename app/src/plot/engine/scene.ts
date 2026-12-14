// The bridge between a PlotModel and the Rust engine: resolved metadata goes over as JSON, series
// data as typed arrays, and only what changed since the last frame is sent again.
import { DEFAULT_LOOK, type Look, type PlotSpec, type Series } from "../contract";
import type { Prim } from "../draw";
import type { Theme } from "../layout2d";
import type { PlotModel } from "../model";
import { loadEngine, type WasmEngine } from "./load";
import { type Nav, navFromArray, navToArray, type ViewName } from "./nav";

export type Backend = "Rust · WebGPU" | "Rust · WebGL2";

export interface SceneOptions {
  hidden: Set<number>;
  hovered: number | null;
  theme: Theme;
  /** Draw the spec title on the figure (2D; exports). */
  title?: boolean;
  legend?: boolean;
}

export interface Pick {
  series: number;
  /** Index into the series' data: a line segment's first point, a point, a grid cell (row-major). */
  element: number;
}

const EMPTY = new Float64Array(0);
const f64 = (a: ArrayLike<number> | undefined): Float64Array =>
  !a ? EMPTY : a instanceof Float64Array ? a : Float64Array.from(a as ArrayLike<number>);
const f32 = (a: ArrayLike<number>): Float32Array => (a instanceof Float32Array ? a : Float32Array.from(a));
const u32 = (a: ArrayLike<number>): Uint32Array => (a instanceof Uint32Array ? a : Uint32Array.from(a));

/** The buffers a series owns, in a fixed order, so identity tells whether anything changed. */
function buffers(s: Series): (ArrayLike<number> | undefined)[] {
  switch (s.kind) {
    case "line":
    case "points":
      return [s.x, s.y, s.z, s.c];
    case "surface":
      return [s.z];
    case "heatmap":
      return [s.v];
    case "vectors":
      return [s.origins, s.dirs];
    case "mesh":
      return [s.positions, s.normals, s.indices];
    case "hline":
      return [];
  }
}
const shape = (s: Series) =>
  s.kind === "surface" || s.kind === "heatmap" ? `${s.kind}:${s.nx}x${s.ny}` : s.kind;

function seriesMeta(s: Series, color: string) {
  const base = { kind: s.kind, label: s.label, color };
  switch (s.kind) {
    case "line":
      return {
        ...base,
        dashed: !!s.dashed,
        colormap: s.colormap,
        cRange: s.cRange,
        width: s.width,
        opacity: s.opacity,
        fade: s.fade,
      };
    case "points":
      return {
        ...base,
        size: s.size,
        measured: !!s.measured,
        colormap: s.colormap,
        cRange: s.cRange,
        opacity: s.opacity,
      };
    case "vectors":
      return {
        ...base,
        width: s.width,
        opacity: s.opacity,
        scale: s.scale,
        uniformLength: s.length === "uniform",
        byMagnitude: s.colorBy === "magnitude",
        colormap: s.colormap,
        cRange: s.cRange,
      };
    case "surface":
    case "heatmap":
      return {
        ...base,
        nx: s.nx,
        ny: s.ny,
        x: s.x,
        y: s.y,
        colormap: s.colormap,
        range: s.range,
        contours: s.contours,
      };
    case "hline":
      return { ...base, level: s.y, bad: !!s.bad };
    default:
      return base;
  }
}

/** The look to draw with: the user's settings, else the plot's own over the defaults. */
export function resolveLook(spec: { look?: PlotSpec["look"] }, user?: Look): Look {
  if (user) return user;
  return {
    light: { ...DEFAULT_LOOK.light, ...spec.look?.light },
    material: { ...DEFAULT_LOOK.material, ...spec.look?.material },
  };
}

export class PlotEngine {
  private lastMeta = "";
  private lastLook = "";
  private sent: { shape: string; bufs: (ArrayLike<number> | undefined)[] }[] = [];

  private constructor(
    readonly wasm: WasmEngine,
    readonly backend: Backend,
  ) {}

  static async create(canvas: HTMLCanvasElement, opts: { forceWebGL?: boolean } = {}): Promise<PlotEngine> {
    const m = await loadEngine();
    const wasm = await m.Engine.create(canvas, !!opts.forceWebGL);
    return new PlotEngine(wasm, wasm.backend() === "WebGPU" ? "Rust · WebGPU" : "Rust · WebGL2");
  }

  /** Sends the model. Metadata only when it changed; a buffer only when it is a different array. */
  setModel(m: PlotModel, o: SceneOptions) {
    const meta = JSON.stringify({
      dims: m.spec.dims,
      extent: m.extent,
      scales: m.scales,
      theme: o.theme,
      title: m.spec.title,
      showTitle: !!o.title,
      legend: o.legend !== false,
      titles: m.titles,
      axisColor: m.axisColor,
      xRange: !!m.spec.axes.x.range,
      equal: m.spec.aspect === "equal",
      yRange: !!m.spec.axes.y.range,
      hidden: [...o.hidden],
      hovered: o.hovered,
      reverse: {
        x: !!m.spec.axes.x.reverse,
        y: !!m.spec.axes.y.reverse,
        z: !!m.spec.axes.z?.reverse,
      },
      series: m.series.map((s, i) => seriesMeta(s, m.seriesColor[i]!)),
    });
    if (meta !== this.lastMeta) {
      this.wasm.set_meta(meta);
      this.lastMeta = meta;
    }
    this.sent.length = Math.min(this.sent.length, m.series.length);
    m.series.forEach((s, i) => {
      const bufs = buffers(s);
      const prev = this.sent[i];
      const sh = shape(s);
      if (prev && prev.shape === sh && prev.bufs.every((b, k) => b === bufs[k])) return;
      this.sent[i] = { shape: sh, bufs };
      switch (s.kind) {
        case "line":
        case "points":
          this.wasm.set_xyz(i, f64(s.x), f64(s.y), f64(s.z));
          this.wasm.set_f32(i, 2, s.c ? f32(s.c) : new Float32Array(0));
          break;
        case "surface":
          this.wasm.set_grid(i, f32(s.z));
          break;
        case "heatmap":
          this.wasm.set_grid(i, f32(s.v));
          break;
        case "vectors":
          this.wasm.set_f32(i, 0, f32(s.origins));
          this.wasm.set_f32(i, 1, f32(s.dirs));
          break;
        case "mesh":
          this.wasm.set_f32(i, 0, f32(s.positions));
          this.wasm.set_f32(i, 1, s.normals ? f32(s.normals) : new Float32Array(0));
          this.wasm.set_indices(i, s.indices ? u32(s.indices) : new Uint32Array(0));
          break;
      }
    });
  }

  resize(width: number, height: number, dpr: number) {
    this.wasm.resize(width, height, dpr);
  }
  render() {
    this.wasm.render();
  }
  /** Labels and figure furniture for the current view, in CSS pixels. */
  overlay(): Prim[] {
    const prims = JSON.parse(this.wasm.overlay()) as Prim[];
    for (const p of prims) if (p.t === "image") p.rgba = Uint8ClampedArray.from(p.rgba);
    return prims;
  }

  nav(): Nav {
    return navFromArray(this.wasm.nav());
  }
  setNav(n: Nav) {
    this.wasm.set_nav(navToArray(n));
  }
  /** Lighting and material: uniforms only, nothing is re-uploaded. */
  setLook(l: Look) {
    const { light: a, material: m } = l;
    const v = [a.intensity, a.softness, a.ambient, a.azimuth, a.elevation, m.shine, m.metal, m.glow, m.glass];
    const key = v.join();
    if (key === this.lastLook) return;
    this.lastLook = key;
    this.wasm.set_look(new Float64Array(v));
  }
  snap(v: ViewName, now: number) {
    this.wasm.snap(v, now);
  }

  /** The 2D window in working space. */
  window(): { x: [number, number]; y: [number, number] } {
    const w = this.wasm.window();
    return { x: [w[0]!, w[1]!], y: [w[2]!, w[3]!] };
  }
  /** The 2D data area in CSS pixels. */
  rect(): { x: number; y: number; w: number; h: number } {
    const r = this.wasm.rect();
    return { x: r[0]!, y: r[1]!, w: r[2]!, h: r[3]! };
  }

  async pick(x: number, y: number): Promise<Pick | null> {
    const r = (await this.wasm.pick(x, y)) as Int32Array | null;
    return r ? { series: r[0]!, element: r[1]! } : null;
  }

  /** The current view rendered off screen: top-down RGBA at `width` x `height` device pixels. */
  async snapshot(opaque = true): Promise<{ rgba: Uint8ClampedArray; width: number; height: number }> {
    const [width, height] = this.wasm.size_px();
    const bytes = (await this.wasm.snapshot(opaque)) as Uint8Array;
    return {
      rgba: new Uint8ClampedArray(bytes.buffer, bytes.byteOffset, bytes.byteLength),
      width: width!,
      height: height!,
    };
  }

  dispose() {
    this.wasm.free();
  }
}
