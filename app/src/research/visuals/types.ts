// The map from every visual and demo in Austin's material to the live plot(s) that now draw it.
import type { PlotDef } from "../plot-def";

export type VisualKind =
  /** assets/*.gif on the explainer */
  | "gif"
  /** a level, mode or panel of time_machine.html */
  | "toolkit"
  /** a live sim on index.html / temporal-mechanics.html */
  | "page-sim"
  /** an HTML viewer or simulator under research-archive/ */
  | "archive-viewer";

export type VisualStatus =
  /** every drawn number comes from calling his functions or reading his data */
  | "live"
  /** nothing in his code or data computes what it shows; the original stays the visual */
  | "illustration-only"
  /** could not be converted; `reason` says exactly why */
  | "not-converted";

export interface Visual {
  /** GIF file name ("temporal-well.gif") or a stable demo id ("toolkit-level-5"). */
  id: string;
  kind: VisualKind;
  /** His title for it. */
  title: string;
  /** Where it lives in his material, "file:line". */
  where: string;
  /** What the ORIGINAL shows, in one or two sentences: quantities, axes/units, scene elements, controls. */
  shows: string;
  /** What the live plot(s) show, in the same terms (omit when there is no live plot). */
  live?: string;
  /**
   * Every way the live plot differs from the original, however small: a quantity, axis, unit,
   * range, default value, scene element, label, readout or control that is missing, added or
   * drawn another way. Camera angle and colors need no entry. Empty means none.
   */
  differences?: Difference[];
  /** His functions and data files that produce its numbers, "file:line what". */
  sources: string[];
  /** plotDef ids that redraw it live (empty unless status is "live"). */
  plots: string[];
  status: VisualStatus;
  /** Required unless fully live: what is not computed, or why it was not converted. */
  reason?: string;
}

export interface VisualGroup {
  defs: PlotDef[];
  visuals: Visual[];
}

/**
 * cosmetic: camera, colours, fonts, layout. missing-feature: something the original shows that the
 * live plot does not (yet): a label, readout, control, contour, per-point colour, reversed axis.
 * value: any default, range, unit or number that differs from the original.
 */
export type DifferenceSeverity = "cosmetic" | "missing-feature" | "value";

export interface Difference {
  severity: DifferenceSeverity;
  text: string;
}
