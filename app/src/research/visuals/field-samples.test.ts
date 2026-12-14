// Field plots sampled point by point: on the line through the bodies, across it, next to a body, far out
// and across the saddle between two bodies (where the slope changes sign), each plotted value against a
// direct call of his function at that point.
import { describe, expect, it } from "vitest";
import type { Series } from "@/plot/contract";
import { nodeLab } from "../lab-node";
import type { PageEval } from "../plot-def";
import { defaultParams } from "../plots";
import * as g1 from "./g1";
import * as pg from "./pg";

const all = [...g1.defs, ...pg.defs];
const get = nodeLab([...new Set(all.flatMap((d) => d.extraScripts ?? []))]);
// biome-ignore lint/suspicious/noExplicitAny: his globals are untyped
const L = get<any>("fieldLab");
const NS_H = 3600e9;
const def = (id: string) => {
  const d = all.find((q) => q.id === id);
  if (!d) throw new Error(id);
  return d;
};
const at = (id: string, t = 0, params: Record<string, number> = {}) =>
  def(id).series(get, { ...defaultParams(def(id)), ...params }, t);
// the start of GIF frame k: the play clock is continuous now, and frame k shows exactly phase k
const mid = (k: number) => g1.GIF_DT * k;
type Grid = Extract<Series, { kind: "surface" | "heatmap" }>;
const field = (ss: Series[]) => {
  const s = ss.find((q) => q.kind === "surface" || q.kind === "heatmap");
  if (!s) throw new Error("no field");
  return s as Grid;
};
const values = (s: Grid) => (s.kind === "surface" ? s.z : s.v);
const nodeX = (s: Grid, i: number) => s.x[0] + ((s.x[1] - s.x[0]) * i) / (s.nx - 1);
const nodeY = (s: Grid, j: number) => s.y[0] + ((s.y[1] - s.y[0]) * j) / (s.ny - 1);
const nearest = (s: Grid, x: number, y: number): [number, number] => [
  Math.max(0, Math.min(s.nx - 1, Math.round(((x - s.x[0]) / (s.x[1] - s.x[0])) * (s.nx - 1)))),
  Math.max(0, Math.min(s.ny - 1, Math.round(((y - s.y[0]) / (s.y[1] - s.y[0])) * (s.ny - 1)))),
];

/**
 * 24+ nodes of a two-body field: each body's node and its neighbours, points along the line through
 * the bodies (inside, between and beyond them), across it at the barycenter, and the four corners.
 */
function binaryNodes(s: Grid, bodies: number[][]): [number, number][] {
  const [a, b] = bodies as [number[], number[]];
  const ux = (b[0] ?? 0) - (a[0] ?? 0);
  const uy = (b[1] ?? 0) - (a[1] ?? 0);
  const out: [number, number][] = [];
  for (const f of [-1, -0.5, -0.25, 0, 0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 1, 1.25, 1.5, 2])
    out.push(nearest(s, (a[0] ?? 0) + f * ux, (a[1] ?? 0) + f * uy)); // the line through the bodies
  for (const f of [-1.5, -1, -0.5, 0.5, 1, 1.5]) out.push(nearest(s, -f * uy, f * ux)); // across it, through the barycenter
  for (const [i, j] of [
    [0, 0],
    [s.nx - 1, 0],
    [0, s.ny - 1],
    [s.nx - 1, s.ny - 1],
  ] as const)
    out.push([i, j]); // far field
  return out;
}

function expectNodes(s: Grid, nodes: [number, number][], f: (x: number, y: number) => number | null) {
  expect(nodes.length).toBeGreaterThanOrEqual(20);
  const v = values(s);
  for (const [i, j] of nodes) {
    const want = f(nodeX(s, i), nodeY(s, j));
    if (want === null) expect(Number.isNaN(v[j * s.nx + i])).toBe(true);
    else expect(v[j * s.nx + i]).toBe(Math.fround(want));
  }
}

describe("g1 gravity fields, sampled", () => {
  const c5 = g1.binary(get);
  const cases = [
    // id, frames, frame -> phase, sign of the plotted value, config
    ["moving-temporal-wells", 80, [0, 13, 20, 47, 79], -1, c5],
    ["well-passes-clock-map", 90, [0, 11, 22, 45, 67], 1, c5],
    ["binary-potential-wells", 70, [0, 17, 35, 52, 69], -1, L.configuration(5, 0)],
  ] as const;
  for (const [id, n, frames, sign, cfg] of cases)
    it(`${id}: 25 nodes per frame equal ±3600e9·gravity at the node`, () => {
      for (const k of frames) {
        const ss = at(id, mid(k));
        const s = field(ss);
        const scene = L.snapshot(cfg, (2 * k) / n);
        const bodies = scene.bodies.map((b: { p: number[] }) => b.p);
        expectNodes(s, binaryNodes(s, bodies), (x, y) => sign * NS_H * L.gravity(cfg, scene, x, y, 0));
      }
    });

  it("the saddle: along the line through the bodies the lag rises toward each body and dips at the barycenter", () => {
    // frame 0: bodies on the x axis at ±3e7 m; the GIF's 49×33 lattice (5e6 m) is every f-th node here
    const s = field(at("moving-temporal-wells", mid(0)));
    const f = (s.nx - 1) / 48;
    expect(f).toBe(Math.round(f));
    const colOf = (i: number) => 24 * f + (i - 24) * f;
    const rowOf = (j: number) => 16 * f + (j - 16) * f;
    const row = (i: number) => -(values(s)[rowOf(16) * s.nx + colOf(i)] ?? 0);
    expect(nodeY(s, rowOf(16))).toBe(0);
    expect(nodeX(s, colOf(24))).toBe(0);
    const lag = (x: number) => NS_H * L.gravity(c5, L.snapshot(c5, 0), x, 0, 0);
    for (const i of [19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29])
      expect(row(i)).toBeCloseTo(lag(nodeX(s, colOf(i))), 3);
    // slope changes sign at the barycenter: it falls toward x = 0 from either body
    expect(row(23)).toBeGreaterThan(row(24));
    expect(row(25)).toBeGreaterThan(row(24));
    expect(row(22)).toBeGreaterThan(row(23));
    expect(row(26)).toBeGreaterThan(row(25));
    // and past each body it falls again (the far side)
    expect(row(31)).toBeLessThan(row(30));
    expect(row(17)).toBeLessThan(row(18));
    // across the line, at the barycenter, the lag falls away from it (a saddle, not a well)
    const col = (j: number) => -(values(s)[rowOf(j) * s.nx + colOf(24)] ?? 0);
    expect(col(17)).toBeLessThan(col(16));
    expect(col(15)).toBeLessThan(col(16));
  });

  it("well-passes-clock-trace: 25 samples of the fixed clock's lag equal gravity at (9e7, 0)", () => {
    const tr = at("well-passes-clock-trace").find((q) => q.label === "Lag over one orbit");
    if (tr?.kind !== "line") throw new Error("trace");
    for (let i = 0; i <= 200; i += 8)
      expect(tr.y[i]).toBe(NS_H * L.gravity(c5, L.snapshot(c5, 2 * (tr.x[i] ?? 0)), g1.PROBE_X, 0, 0));
    // in line with the bodies (phase 0, ½) it peaks, broadside (¼, ¾) it dips
    expect(tr.y[0]).toBeGreaterThan(tr.y[50] ?? 0);
    expect(tr.y[100]).toBeGreaterThan(tr.y[150] ?? 0);
  });
});

describe("outside-field maps and profiles, sampled", () => {
  const P = get<PageEval>(`page:${pg.OF}`);
  const lagAt = (ring: boolean, i: number, x: number, y: number, k: "total" | "lattices") =>
    P<number>(`lagAt(${x},${y},${ring ? `ringViews[${i}]` : "arrayBodies"},${ring ? "radiusM" : "AU"}).${k}`);
  const outerEdge = P<number>("outerEdge");

  for (const ring of [true, false])
    for (const lattices of [false, true])
      it(`of-${ring ? "ring" : "array"}-map (${lattices ? "lattices" : "all masses"}): 25+ nodes equal his lagAt at his cell centres`, {
        timeout: 120_000,
      }, () => {
        for (const time of ring ? [0, 3.5, 11.25] : [0]) {
          const params = { sources: lattices ? 1 : 0, ...(ring ? { time } : {}) };
          const s = field(at(ring ? "of-ring-map" : "of-array-map", 0, params));
          expect([s.nx, s.ny]).toEqual([97, 97]);
          const frame = Math.round(time * 48);
          const k = lattices ? "lattices" : "total";
          // his raster: ((col + .5)/97·2 − 1)·3.25
          const his = (c: number) => (((c + 0.5) / 97) * 2 - 1) * 3.25;
          const nodes: [number, number][] = [];
          for (const c of [0, 6, 12, 20, 30, 40, 44, 48, 52, 56, 66, 76, 84, 90, 96])
            nodes.push([c, 48], [48, c]);
          nodes.push([0, 0], [96, 0], [0, 96], [96, 96], [70, 30], [25, 80]);
          const v = values(s);
          for (const [i, j] of nodes) {
            expect(nodeX(s, i)).toBeCloseTo(his(i), 12);
            expect(nodeY(s, j)).toBeCloseTo(his(j), 12);
            const x = his(i);
            const y = his(j);
            if (ring && Math.hypot(x, y) < outerEdge) expect(Number.isNaN(v[j * 97 + i])).toBe(true);
            else expect(v[j * 97 + i]).toBe(Math.fround(lagAt(ring, frame, x, y, k)));
          }
        }
      });

  it("of-array-map: between two in-plane masses the slope changes sign", { timeout: 60_000 }, () => {
    // the in-plane masses at (1/√2, ±1/√2) AU are nearest cells (59, 59) and (59, 37): along column 59
    // the lag falls from one, reaches a minimum between them, and rises into the other
    const s = field(at("of-array-map"));
    const col = Array.from({ length: 23 }, (_, k) => values(s)[(59 - k) * 97 + 59] ?? 0);
    const slope = col.slice(1).map((v, i) => Math.sign(v - (col[i] ?? 0)));
    expect(slope[0]).toBe(-1);
    expect(slope.at(-1)).toBe(1);
    const turn = slope.indexOf(1);
    expect(turn).toBeGreaterThan(5);
    expect(slope.slice(turn).every((q) => q === 1)).toBe(true);
    expect(slope.slice(0, turn).every((q) => q === -1)).toBe(true);
    // the minimum sits on the x axis, halfway (row 48, y ≈ 0)
    expect(col.indexOf(Math.min(...col))).toBe(11);
  });

  for (const ring of [true, false])
    it(`of-${ring ? "ring" : "array"}-profile: 24+ samples of both curves equal lagAt(r, 0)`, () => {
      for (const time of ring ? [0, 7.3] : [0]) {
        const ss = at(ring ? "of-ring-profile" : "of-array-profile", 0, ring ? { time } : {});
        const frame = Math.round(time * 48);
        const lines = ss.filter((q) => q.kind === "line") as Extract<Series, { kind: "line" }>[];
        const total = lines.find((q) => /all masses/i.test(q.label));
        const latt = lines.find((q) => /lattices/i.test(q.label));
        if (!total || !latt) throw new Error("profile lines");
        for (const [s, k] of [
          [total, "total"],
          [latt, "lattices"],
        ] as const) {
          expect(s.x.length).toBeGreaterThanOrEqual(24);
          for (let i = 0; i < s.x.length; i += Math.max(1, Math.floor(s.x.length / 30)))
            expect(s.y[i]).toBe(lagAt(ring, frame, s.x[i] ?? 0, 0, k));
        }
        if (ring) expect(total.x[0]).toBeCloseTo(outerEdge, 12);
      }
    });
});
