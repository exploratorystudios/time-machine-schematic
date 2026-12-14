// Render quality for every plot: antialiasing, resolution and how lines are drawn. View state
// only, kept across sessions.
import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface Quality {
  /** 4x multisampling. */
  aa: boolean;
  /** Times the screen's own pixel density, 0.5..2. */
  resScale: number;
  /** Multiplies every plotted line's width. */
  lineWidth: number;
  /** 0..1: a soft halo around plotted lines. */
  lineGlow: number;
}

export type QualityPreset = "fast" | "balanced" | "pretty";

export const QUALITY_PRESETS: Record<QualityPreset, Quality> = {
  fast: { aa: false, resScale: 0.75, lineWidth: 1, lineGlow: 0 },
  balanced: { aa: true, resScale: 1, lineWidth: 1, lineGlow: 0 },
  pretty: { aa: true, resScale: 1.5, lineWidth: 1.25, lineGlow: 0.35 },
};

export const presetOf = (q: Quality): QualityPreset | null =>
  (Object.keys(QUALITY_PRESETS) as QualityPreset[]).find((k) => {
    const p = QUALITY_PRESETS[k];
    return (
      p.aa === q.aa &&
      Math.abs(p.resScale - q.resScale) < 1e-3 &&
      Math.abs(p.lineWidth - q.lineWidth) < 1e-3 &&
      Math.abs(p.lineGlow - q.lineGlow) < 1e-3
    );
  }) ?? null;

/** Device pixels per CSS pixel to render at: the screen's density times the scale, within 0.5..3. */
export const renderDpr = (q: Pick<Quality, "resScale">, screen = window.devicePixelRatio || 1) =>
  Math.min(3, Math.max(0.5, Math.min(2, screen) * q.resScale));

export const useQuality = create<Quality & { set: (p: Partial<Quality>) => void }>()(
  persist(
    (set) => ({
      ...QUALITY_PRESETS.balanced,
      set: (p) => set(p),
    }),
    { name: "tm-plot-quality", version: 1 },
  ),
);
