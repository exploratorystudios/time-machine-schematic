// Colormaps as evenly spaced stops (sampled from matplotlib's tables), linearly interpolated.
type RGB = [number, number, number];
const hex = (s: string): RGB => [
  Number.parseInt(s.slice(0, 2), 16) / 255,
  Number.parseInt(s.slice(2, 4), 16) / 255,
  Number.parseInt(s.slice(4, 6), 16) / 255,
];
const table = (s: string) => s.split(" ").map(hex);

export const COLORMAPS: Record<string, RGB[]> = {
  viridis: table("440154 482475 414487 355f8d 2a788e 21918c 22a884 44bf70 7ad151 bddf26 fde725"),
  magma: table("000004 140e36 3b0f70 641a80 8c2981 b73779 de4968 f7705c fe9f6d fecf92 fcfdbf"),
  inferno: table("000004 160b39 420a68 6a176e 932667 bc3754 dd513a f37819 fca50a f6d746 fcffa4"),
  plasma: table("0d0887 41049d 6a00a8 8f0da4 b12a90 cc4778 e16462 f2844b fca636 fcce25 f0f921"),
  cividis: table("00224e 123570 3b496c 575d6d 707173 8a8678 a59c74 c3b369 e1cc55 fee838 fee838"),
  coolwarm: table("3b4cc0 5977e3 7b9ff9 9ebeff c0d4f5 dddcdc f2cbb7 f7ac8e ee8468 d65244 b40426"),
  // Austin's signed interference colours: his own mix() over his palettes.minus (n < 0, green,
  // "opposed") and palettes.plus (n ≥ 0, magenta, "aligned"), lab/viewer.js:585-601, sampled at 41
  // even steps of n from −1 to 1. A data table only; zero sits in the middle.
  "magenta-green": table(
    "ccffe0 befad7 aff5ce a1f0c5 92ebbc 84e6b3 76e0aa 67dba1 59d698 4ad18f 3ccc86 38bf7e 35b377 31a66f 2e9a68 2a8d60 268058 237451 1f6749 1c5b42 4a2460 57296b 642e77 723282 7f378e 8c3c99 9941a4 a646b0 b44abb c14fc7 ce54d2 d35fd6 d86ada dd76df e281e3 e78ce7 eb97eb f0a2ef f5aef4 fab9f8 ffc4fc",
  ),
  // Austin's field-layer palettes, lab/viewer.js:585-592.
  "field-temporal": table("143aaa 18b2a0 ffd078"),
  "field-gravity": table("603612 de9238 ffecb2"),
  "field-magnetic": table("102a74 34aaec dcf8ff"),
  "field-stacks": table("28185c 8c5ce6 ffd696"),
  // Austin's signed wave colours, lab/toolkit.js:260: P + (col − P)·0.9|v| with P = #0c1929 at zero,
  // #79c8fb for v > 0 and #ffd18c for v < 0. Linear in |v| each side, so three stops are exact.
  "wave-blue-gold": table("e7bf82 0c1929 6eb6e6"),
  turbo: table("30123b 4662d7 36aaf9 1ae4b6 72fe5e c8ef34 faba39 f66b19 ca2a04 7a0403 7a0403"),
};

/** Maps whose middle means zero: an unfixed range is made symmetric about it. */
export const DIVERGING = new Set(["magenta-green", "wave-blue-gold"]);

export function colormapNames(): string[] {
  return Object.keys(COLORMAPS);
}

/** t in [0,1] (clamped; NaN gives a neutral gray) to linear-in-sRGB [r,g,b] in 0..1. */
export function sampleColormap(name: string | undefined, t: number): RGB {
  if (!Number.isFinite(t)) return [0.5, 0.5, 0.5];
  const stops = COLORMAPS[name ?? "viridis"] ?? COLORMAPS.viridis!;
  const x = Math.min(1, Math.max(0, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  const f = x - i;
  const a = stops[i]!;
  const b = stops[i + 1]!;
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

/** RGBA bytes for a grid of values (row-major, nx fastest), normalized to [lo, hi]. */
export function colormapRGBA(
  v: ArrayLike<number>,
  lo: number,
  hi: number,
  name?: string,
  out = new Uint8ClampedArray(v.length * 4),
): Uint8ClampedArray {
  const span = hi - lo || 1;
  for (let i = 0; i < v.length; i++) {
    const val = v[i]!;
    const [r, g, b] = sampleColormap(name, (val - lo) / span);
    out[i * 4] = r * 255;
    out[i * 4 + 1] = g * 255;
    out[i * 4 + 2] = b * 255;
    out[i * 4 + 3] = Number.isFinite(val) ? 255 : 0;
  }
  return out;
}

export function cssColor([r, g, b]: RGB): string {
  return `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)})`;
}
