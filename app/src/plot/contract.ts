// The plot request every page, the math agent and the paper exporter speak. The engine in this
// folder renders it; nothing outside src/plot draws plots by hand.
import type { Formula, SourceRef, SymbolDef, SymbolId } from "@/symbols/contract";

export type Scale = "linear" | "log";

export interface Axis {
  label: string;
  sym?: SymbolId;
  unit?: string;
  scale?: Scale;
  range?: [number, number];
  /** Draw this axis high to low (requested by the research plots; additive, optional). */
  reverse?: boolean;
}

type Num = number[] | Float32Array | Float64Array;

export type Series =
  | {
      kind: "line";
      sym?: SymbolId;
      label: string;
      /** A fixed color (his own part colors); wins over the palette. Additive, optional. */
      color?: string;
      x: Num;
      y: Num;
      z?: Num;
      dashed?: boolean;
      /** Stroke width in px instead of the default (field styles; additive, optional). */
      width?: number;
      /** 0..1, multiplies the series' alpha. */
      opacity?: number;
      /** Alpha at the first and at the last point, blended along the line: a fading trail. */
      fade?: [number, number];
      /** Per-point value mapped through `colormap` (requested by the research plots; additive, optional). */
      c?: Num;
      colormap?: string;
      /** Fixed range of `c` for the colormap. */
      cRange?: [number, number];
    }
  | {
      kind: "points";
      sym?: SymbolId;
      label: string;
      /** A fixed color (his own part colors); wins over the palette. Additive, optional. */
      color?: string;
      x: Num;
      y: Num;
      z?: Num;
      size?: number;
      measured?: boolean;
      /** 0..1, multiplies the series' alpha (additive, optional). */
      opacity?: number;
      /** Per-point value mapped through `colormap` (requested by the research plots; additive, optional). */
      c?: Num;
      colormap?: string;
      /** Fixed range of `c` for the colormap. */
      cRange?: [number, number];
    }
  | {
      kind: "surface";
      sym?: SymbolId;
      label: string;
      nx: number;
      ny: number;
      x: [number, number];
      y: [number, number];
      z: Float32Array;
      colormap?: string;
      /**
       * Fixed value range of the colormap (requested by the research plots; additive, optional).
       * Without it the renderer scales colors to each frame's own min/max, so an animated field
       * flickers and neighbouring maps cannot share one scale. Renderers may ignore it for now.
       */
      range?: [number, number];
      /**
       * Contour levels to draw as lines over the grid, in its value units (requested by the
       * research plots; additive, optional).
       */
      contours?: number[];
    }
  | {
      kind: "heatmap";
      sym?: SymbolId;
      label: string;
      nx: number;
      ny: number;
      x: [number, number];
      y: [number, number];
      v: Float32Array;
      colormap?: string;
      /**
       * Fixed value range of the colormap (requested by the research plots; additive, optional).
       * Without it the renderer scales colors to each frame's own min/max, so an animated field
       * flickers and neighbouring maps cannot share one scale. Renderers may ignore it for now.
       */
      range?: [number, number];
      /**
       * Contour levels to draw as lines over the grid, in its value units (requested by the
       * research plots; additive, optional).
       */
      contours?: number[];
    }
  | {
      kind: "vectors";
      sym?: SymbolId;
      label: string;
      /** A fixed color; wins over the palette. Additive, optional. */
      color?: string;
      origins: Float32Array;
      dirs: Float32Array;
      /** Field styles (additive, optional). Shaft width in px. */
      width?: number;
      opacity?: number;
      /** Multiplies every arrow's length. */
      scale?: number;
      /** "uniform": every arrow at the mean length, so the color carries the magnitude. */
      length?: "magnitude" | "uniform";
      /** "magnitude": each arrow colored by its length through `colormap`, over `cRange` if given. */
      colorBy?: "magnitude";
      colormap?: string;
      cRange?: [number, number];
    }
  | {
      kind: "mesh";
      sym?: SymbolId;
      label: string;
      /** A fixed color (his own part colors); wins over the palette. Additive, optional. */
      color?: string;
      positions: Float32Array;
      indices?: Uint32Array;
      normals?: Float32Array;
    }
  | { kind: "hline"; label: string; y: number; bad?: boolean };

export interface Param {
  id: string;
  sym?: SymbolId;
  label: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  /** A choice, not a quantity: the value is one of these, shown by label (never as a slider). */
  options?: { value: number; label: string }[];
}

export interface PlotSpec {
  id: string;
  title: string;
  dims: 2 | 3;
  axes: { x: Axis; y: Axis; z?: Axis };
  series: Series[];
  /** Sliders. When present, `build(params)` regenerates series live. */
  params?: Param[];
  build?: (p: Record<string, number>, t: number) => Series[];
  animate?: boolean;
  /**
   * "equal": in 2D one data unit on x is as long as one on y; the plot area letterboxes instead
   * of stretching (round rings stay round). Additive, optional.
   */
  aspect?: "equal";
  /**
   * Axis ranges that follow the sliders or the clock (his scrolling windows). Wins over
   * `axes.*.range` where it returns a value. Additive, optional.
   */
  axisRange?: (
    p: Record<string, number>,
    t: number,
  ) => { x?: [number, number]; y?: [number, number]; z?: [number, number] };
  symbols?: SymbolDef[];
  formulas?: Formula[];
  source?: SourceRef;
  /** Default lighting and material for this plot; the user's panel settings override it. */
  look?: { light?: Partial<Look["light"]>; material?: Partial<Look["material"]> };
  /** Simulated vs measured, the same provenance rule as the papers. */
  provenance?: "computed-from-austins-model" | "measured" | "agent-generated";
  /** Typed by the user in the formula bar: neither Austin's nor the agent's (no provenance set). */
  byUser?: boolean;
  note?: string;
}

/** JSON-safe form for the agent and saved plots (typed arrays become number[]; no `build`). */
export type PlotJSON = Omit<PlotSpec, "build">;

/**
 * How 3D plots are lit and what their surfaces are made of. View state, not data: it never
 * changes a plotted value. The properties panel edits it; the engine reads it as uniforms.
 */
export interface Look {
  light: {
    /** Key light strength, 0..2. */
    intensity: number;
    /** 0 = hard single light, 1 = fully wrapped soft light. */
    softness: number;
    /** Fill from the sky/ground hemisphere, 0..1. */
    ambient: number;
    /** Key light direction, degrees. */
    azimuth: number;
    elevation: number;
  };
  material: {
    /** Grit to shine: 0 = rough and matte, 1 = polished. */
    shine: number;
    /** 0 = plastic-like, 1 = metallic reflections tinted by the surface color. */
    metal: number;
    /** Self-illumination in the surface's own color, 0..1. */
    glow: number;
    /** 0 = opaque, 1 = clear glass (transparent, bright at grazing angles). */
    glass: number;
  };
}

export const DEFAULT_LOOK: Look = {
  light: { intensity: 1, softness: 0.7, ambient: 0.45, azimuth: 35, elevation: 50 },
  material: { shine: 0.35, metal: 0, glow: 0, glass: 0 },
};

/** Named starting points for the material sliders. */
export const MATERIAL_PRESETS: Record<string, Look["material"]> = {
  Matte: { shine: 0.05, metal: 0, glow: 0, glass: 0 },
  Satin: { shine: 0.35, metal: 0, glow: 0, glass: 0 },
  Gloss: { shine: 0.85, metal: 0, glow: 0, glass: 0 },
  Metal: { shine: 0.75, metal: 1, glow: 0, glass: 0 },
  Glow: { shine: 0.3, metal: 0, glow: 0.8, glass: 0 },
  Glass: { shine: 0.95, metal: 0, glow: 0, glass: 0.75 },
};
