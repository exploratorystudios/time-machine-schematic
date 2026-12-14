/**
 * Glass materials for the Glass style. A material is three numbers (how much fill tints the pane,
 * how far the backdrop blurs, how much it saturates) plus a finish; one strength slider per mode
 * scales them. Everything here is pure: apply.ts turns the result into CSS variables theme.css reads.
 */
import { luminance, type Palette } from "./palettes";

export type GlassFinish = "bevel" | "sheen" | "grain" | "none";

export interface GlassMaterial {
  id: "liquid-3d" | "liquid" | "frosted" | "blurred" | "clear";
  name: string;
  description: string;
  /** Fill opacity of a pane at the middle strength, before readability floors. */
  tint: number;
  /** Backdrop blur in px at the middle strength. */
  blur: number;
  saturate: number;
  finish: GlassFinish;
}

export const GLASS_MATERIALS: GlassMaterial[] = [
  {
    id: "liquid-3d",
    name: "Liquid 3D",
    description: "Thin and clear, with a lit bevel on raised panes.",
    tint: 0.14,
    blur: 10,
    saturate: 1.9,
    finish: "bevel",
  },
  {
    id: "liquid",
    name: "Liquid",
    description: "Thin and clear, with a soft top sheen.",
    tint: 0.14,
    blur: 10,
    saturate: 1.9,
    finish: "sheen",
  },
  {
    id: "frosted",
    name: "Frosted",
    description: "Milky panes with a fine grain.",
    tint: 0.6,
    blur: 26,
    saturate: 1.7,
    finish: "grain",
  },
  {
    id: "blurred",
    name: "Blurred",
    description: "Light fill over a heavy blur.",
    tint: 0.26,
    blur: 48,
    saturate: 1.25,
    finish: "none",
  },
  {
    id: "clear",
    name: "Clear",
    description: "See-through panes, no blur at all.",
    tint: 0.42,
    blur: 0,
    saturate: 1,
    finish: "none",
  },
];

export type GlassMaterialId = GlassMaterial["id"];
export const DEFAULT_GLASS_MATERIAL: GlassMaterialId = "liquid-3d";
/** Dark backdrops need far less fill to read, so dark starts lower. */
export const DEFAULT_GLASS_STRENGTH = { light: 40, dark: 15 };

export function findGlassMaterial(id: string): GlassMaterial {
  return GLASS_MATERIALS.find((m) => m.id === id) ?? (GLASS_MATERIALS[0] as GlassMaterial);
}

/** Below this share of the slider the blur fades in from nothing instead of jumping on. */
const FADE_IN = 0.15;
/** The blur every pane gets once glass is fully on, so text over it never sits on a sharp image. */
const READ_BLUR = 12;

/**
 * Slider (0-100) to how blur and fill scale. Both are 1 at 50, so the material's own numbers are the
 * middle. Fill runs 0.35x to 2x; blur runs 0.2x to 2x but is also faded in over the first 15%.
 */
export function strengthCurve(strength: number) {
  const t = Math.min(1, Math.max(0, strength / 100));
  const on = Math.min(1, t / FADE_IN);
  const rise = Math.max(0, (t - FADE_IN) / (1 - FADE_IN));
  const half = (lo: number) => (t <= 0.5 ? lo + ((1 - lo) * t) / 0.5 : 1 + (t - 0.5) / 0.5);
  return { on, rise, blurScale: half(0.2) * on, fillScale: half(0.35) };
}

/**
 * The material's blur at this strength. Never below its own scaled blur; past the fade-in the
 * readable floor climbs towards twice the base, so a thin material (under 12px) still responds.
 */
export function blurPx(base: number, strength: number): number {
  const { on, rise, blurScale } = strengthCurve(strength);
  const floor = READ_BLUR * on + rise * Math.max(0, 2 * base - READ_BLUR);
  return Math.max(floor, base * blurScale);
}

/** Brightness of the backdrop, as luminance quartiles. */
export interface Tone {
  lo: number;
  mid: number;
  hi: number;
}

export function toneOf(samples: number[]): Tone {
  if (samples.length === 0) return { lo: 0, mid: 0, hi: 0 };
  const s = samples.slice().sort((x, y) => x - y);
  const pick = (share: number) => s[Math.min(s.length - 1, Math.trunc(s.length * share))] as number;
  return { lo: pick(1 / 4), mid: pick(1 / 2), hi: pick(3 / 4) };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Pane luminance text needs: at most this in dark mode, at least this in light mode. */
const DARK_PANE_MAX = 0.15;
const LIGHT_PANE_MIN = 0.72;
/** Luminance of a light pane's own fill. */
const LIGHT_FILL = 0.95;

/**
 * How opaque panes must be (floor) and how far to darken them towards ink (shade) so text reads
 * over this backdrop. Dark: the brightest quarter seen through the pane must stay under the max.
 * Light: mixing the fill over the darkest quarter must reach the min.
 */
export function readability(tone: Tone, dark: boolean): { floor: number; shade: number } {
  if (dark) {
    const needed = 1 - DARK_PANE_MAX / Math.max(tone.hi, 1e-3);
    return { floor: clamp(needed, 0, 0.9), shade: 0 };
  }
  const shortfall = LIGHT_PANE_MIN - tone.lo;
  const floor = shortfall <= 0 ? 0 : clamp(shortfall / (LIGHT_FILL - tone.lo), 0, 0.88);
  const shade = 0.12 * clamp((tone.mid - 0.45) / 0.4, 0, 1);
  return { floor, shade };
}

/**
 * The Glass backdrop is theme.css's --app-bg: three soft blobs over a base. Sampled by area, the
 * base covers most of the window, so it gets most of the weight. Keep in step with theme.css.
 */
export function backdropTone(p: Palette, dark: boolean): Tone {
  const k = Math.min(1, p.chroma / 0.09);
  const stops = dark
    ? {
        blobs: [
          [0.38, 0.12, p.hue],
          [0.34, 0.11, p.hue2],
          [0.3, 0.08, p.hue + 40],
        ],
        base: [0.15, 0.02, p.hue],
      }
    : {
        blobs: [
          [0.84, 0.11, p.hue],
          [0.86, 0.1, p.hue2],
          [0.88, 0.08, p.hue + 40],
        ],
        base: [0.95, 0.02, p.hue],
      };
  const y = ([l, c, h]: number[]) => luminance(l as number, (c as number) * k, h as number);
  const base = y(stops.base);
  return toneOf([...stops.blobs.map(y), base, base, base, base, base]);
}

/** Per-mode floors: light panes need body to keep mid-grey muted text legible; dark ones don't. */
const FLOORS = {
  light: { pane: 0.64, raised: 0.45, float: 0.8, tone: 0.06 },
  dark: { pane: 0.4, raised: 0, float: 0.7, tone: 0 },
};

/** Every glass variable theme.css reads, for one material, strength, palette and mode. */
export function glassVars(
  material: GlassMaterial,
  strength: number,
  palette: Palette,
  dark: boolean,
): Record<string, string> {
  const { fillScale } = strengthCurve(strength);
  const read = readability(backdropTone(palette, dark), dark);
  const f = dark ? FLOORS.dark : FLOORS.light;
  const alpha = (a: number) => Math.min(0.96, a * fillScale).toFixed(3);
  // Clear keeps its see-through fill as the slider; nothing floors it.
  const clear = material.id === "clear";
  const pane = clear ? material.tint : Math.max(material.tint, f.pane, read.floor);
  const raised = clear ? material.tint : Math.max(material.tint + 0.14, f.raised, read.floor);
  // Menus, popovers, dialogs and tooltips float over anything, page text included, so light ones keep more body.
  const float = clear ? material.tint + 0.14 : Math.max(material.tint + 0.14, f.float, read.floor);
  return {
    // Clear has no blur at all, not even the readable floor.
    "--g-blur": clear ? "0px" : `${blurPx(material.blur, strength).toFixed(1)}px`,
    "--g-sat": String(material.saturate),
    "--g-a-pane": alpha(pane),
    "--g-a-raised": alpha(raised),
    "--g-a-well": alpha(pane * 0.8),
    "--g-a-float": alpha(float),
    "--g-tone": `${(Math.max(read.shade, f.tone) * 100).toFixed(1)}%`,
  };
}
