// The chamber's magnets as Austin draws them: a short cylinder along the magnet's axis n, 0.01 s in radius
// and 0.02 s long for the Core Magnet (his lab/viewer.js: "Magnets are cylinders, 0.01 s in radius and 0.02 s
// long, along their moment"; an Orbit Magnet has his model's radius √2·0.01 s), striped around its side, with
// a white stripe that turns to show it spinning about its own axis and a cap on the + end (his GIFs
// central-magnet.gif and outer-electromagnets.gif). One function draws every magnet, so the Core Magnet is the
// same object in every plot.
import type { Series } from "@/plot/contract";

type V = [number, number, number];

export interface Magnet {
  /** Legend name, e.g. "Core Magnet". */
  label: string;
  /** Centre and unit axis (his part's .p and .n). */
  p: number[];
  n: number[];
  /** Radius and half-length, in the plot's units. */
  r: number;
  half: number;
  /** Body and cap color (his part color). */
  color: string;
}

/** His stripe colors: dark slate between the colored stripes, one white stripe to show the spin. */
export const STRIPE = { dark: "#33415c", white: "#f4f7ff" };
const SIDES = 24;
const STRIPES = 8;

class Geo {
  pos: number[] = [];
  nor: number[] = [];
  idx: number[] = [];
  tri(a: V, b: V, c: V, na: V, nb: V, nc: V) {
    const i = this.pos.length / 3;
    this.pos.push(...a, ...b, ...c);
    this.nor.push(...na, ...nb, ...nc);
    this.idx.push(i, i + 1, i + 2);
  }
  mesh(label: string, color: string): Series {
    return {
      kind: "mesh",
      label,
      color,
      positions: new Float32Array(this.pos),
      normals: new Float32Array(this.nor),
      indices: new Uint32Array(this.idx),
    };
  }
}

const unit = (v: number[]): V => {
  const l = Math.hypot(v[0] ?? 0, v[1] ?? 0, v[2] ?? 0) || 1;
  return [(v[0] ?? 0) / l, (v[1] ?? 0) / l, (v[2] ?? 0) / l];
};
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/**
 * Every magnet as meshes: one per label in its own color (body stripes and + cap, named in the legend),
 * plus one shared mesh of dark stripes and one of white stripes, so a scene of four magnets adds six
 * legend entries, not twelve. `spin` (turns) rotates the stripes about each magnet's own axis.
 */
export function magnetSeries(magnets: Magnet[], spin = 0): Series[] {
  const dark = new Geo();
  const white = new Geo();
  // magnets that share a label (the three Orbit Magnets of a chamber) share one mesh and one legend entry
  const owns = new Map<string, { geo: Geo; color: string }>();
  for (const m of magnets) {
    if (!owns.has(m.label)) owns.set(m.label, { geo: new Geo(), color: m.color });
    const own = (owns.get(m.label) as { geo: Geo }).geo;
    const n = unit(m.n);
    const ref: V = Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    const u = unit(cross(n, ref));
    const v = cross(n, u);
    const c = m.p;
    const at = (a: number, h: number, r = m.r): V => {
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      return [0, 1, 2].map((k) => (c[k] ?? 0) + r * (ca * u[k]! + sa * v[k]!) + h * n[k]!) as V;
    };
    const radial = (a: number): V => [0, 1, 2].map((k) => Math.cos(a) * u[k]! + Math.sin(a) * v[k]!) as V;
    const phase = 2 * Math.PI * spin;
    for (let k = 0; k < SIDES; k++) {
      const a0 = phase + (2 * Math.PI * k) / SIDES;
      const a1 = phase + (2 * Math.PI * (k + 1)) / SIDES;
      const stripe = Math.floor((k * STRIPES) / SIDES);
      const g = stripe === 0 ? white : stripe % 2 ? dark : own;
      const [p00, p01, p10, p11] = [at(a0, -m.half), at(a0, m.half), at(a1, -m.half), at(a1, m.half)];
      const [r0, r1] = [radial(a0), radial(a1)];
      g.tri(p00, p10, p11, r0, r1, r1);
      g.tri(p00, p11, p01, r0, r1, r0);
      // the + end cap, in the magnet's own color
      own.tri(at(0, m.half, 0), at(a0, m.half), at(a1, m.half), n, n, n);
      // the - end, dark
      const back: V = [-n[0], -n[1], -n[2]];
      dark.tri(at(0, -m.half, 0), at(a1, -m.half), at(a0, -m.half), back, back, back);
    }
  }
  const out: Series[] = [...owns].map(([label, o]) => o.geo.mesh(label, o.color));
  if (magnets.length) out.push(dark.mesh("Magnet bodies (stripes)", STRIPE.dark));
  if (magnets.length) out.push(white.mesh("White stripe: turns as each magnet spins", STRIPE.white));
  return out;
}
