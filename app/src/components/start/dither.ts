// Ordered dithering: a Bayer threshold matrix decides, pixel by pixel, which of two neighbouring
// palette steps a smooth value lands on. No randomness, so a still frame is stable.

/** The 4×4 Bayer matrix, values 0..15. */
export const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
] as const;

/** The threshold at a pixel, in (0, 1): (m + 0.5) / 16. */
export function bayer(x: number, y: number): number {
  return (BAYER4[((y % 4) + 4) % 4]![((x % 4) + 4) % 4]! + 0.5) / 16;
}

/**
 * Quantizes `value` (0..1, clamped) to one of `levels` steps (0..levels-1) with ordered dithering:
 * the fraction between two steps is the share of pixels that take the upper one.
 */
export function ditherLevel(value: number, x: number, y: number, levels: number): number {
  if (levels < 2) return 0;
  const v = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  const scaled = v * (levels - 1);
  const base = Math.floor(scaled);
  return Math.min(levels - 1, base + (scaled - base > bayer(x, y) ? 1 : 0));
}

/** One-bit form: is this pixel lit at `value` coverage? */
export const dither = (value: number, x: number, y: number) => ditherLevel(value, x, y, 2) === 1;
