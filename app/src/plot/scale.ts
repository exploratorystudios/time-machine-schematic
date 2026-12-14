import type { Axis, Scale } from "./contract";

/** Data value to the axis' working space (log10 for log axes; non-positive goes NaN there). */
export function fwd(v: number, scale: Scale | undefined): number {
  return scale === "log" ? (v > 0 ? Math.log10(v) : Number.NaN) : v;
}
export function inv(v: number, scale: Scale | undefined): number {
  return scale === "log" ? 10 ** v : v;
}

/** A linear map from working-space [d0,d1] onto [r0,r1]. */
export interface Lin {
  d0: number;
  d1: number;
  r0: number;
  r1: number;
  scale?: Scale;
}
export function mapTo(m: Lin, v: number): number {
  const w = fwd(v, m.scale);
  return m.r0 + ((w - m.d0) / (m.d1 - m.d0 || 1)) * (m.r1 - m.r0);
}
export function mapFrom(m: Lin, r: number): number {
  return inv(m.d0 + ((r - m.r0) / (m.r1 - m.r0 || 1)) * (m.d1 - m.d0), m.scale);
}

export interface Tick {
  /** Position in working space. */
  w: number;
  value: number;
  label: string;
  /** For log decades: "10" with this as its exponent, rendered raised. */
  sup?: string;
  minor?: boolean;
}

function niceStep(span: number, target: number): number {
  const raw = span / Math.max(1, target);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag;
}

/** Readable number: trims float noise, switches to a×10ⁿ outside 1e-3..1e5. */
export function formatNumber(v: number, step?: number): string {
  if (!Number.isFinite(v)) return String(v);
  if (v === 0) return "0";
  const a = Math.abs(v);
  if (a >= 1e5 || a < 1e-3) {
    const e = Math.floor(Math.log10(a));
    const m = v / 10 ** e;
    const ms = Number(m.toPrecision(3)).toString();
    return `${ms === "1" ? "" : ms === "-1" ? "-" : `${ms}×`}10${toSup(String(e))}`;
  }
  const dec = step ? Math.max(0, Math.min(8, -Math.floor(Math.log10(step) + 1e-9))) : 4;
  return Number(v.toFixed(dec)).toString();
}

const SUP: Record<string, string> = {
  "-": "⁻",
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
};
export function toSup(s: string): string {
  return [...s].map((c) => SUP[c] ?? c).join("");
}

/** Ticks over working-space [w0, w1]: nice linear steps, or decades (+ 2..9 minors) on log axes. */
export function ticks(w0: number, w1: number, scale: Scale | undefined, target = 6): Tick[] {
  const lo = Math.min(w0, w1);
  const hi = Math.max(w0, w1);
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi - lo <= 0) return [];
  const out: Tick[] = [];
  if (scale === "log") {
    const span = hi - lo;
    const every = span > target * 2 ? Math.ceil(span / target) : 1;
    for (let e = Math.ceil(lo); e <= Math.floor(hi); e++) {
      if (e % every) continue;
      out.push({ w: e, value: 10 ** e, label: `10${toSup(String(e))}`, sup: String(e) });
    }
    if (span < 1.2 || out.length < 2) {
      // Under a decade: fall back to linear ticks on the values themselves.
      const v0 = 10 ** lo;
      const v1 = 10 ** hi;
      const st = niceStep(v1 - v0, target);
      for (let v = Math.ceil(v0 / st) * st; v <= v1 + st * 1e-9; v += st)
        if (v > 0) out.push({ w: Math.log10(v), value: v, label: formatNumber(v, st) });
    } else if (span <= 6) {
      for (let e = Math.floor(lo); e <= hi; e++)
        for (let m = 2; m <= 9; m++) {
          const w = e + Math.log10(m);
          if (w >= lo && w <= hi) out.push({ w, value: 10 ** w, label: "", minor: true });
        }
    }
    return out.sort((a, b) => a.w - b.w);
  }
  const st = niceStep(hi - lo, target);
  for (let v = Math.ceil(lo / st - 1e-9) * st; v <= hi + st * 1e-9; v += st) {
    const r = Math.abs(v) < st * 1e-9 ? 0 : v;
    out.push({ w: r, value: r, label: formatNumber(r, st) });
  }
  return out;
}

export function axisTitle(a: Axis | undefined): string {
  if (!a) return "";
  return a.unit ? `${a.label} [${a.unit}]` : a.label;
}
