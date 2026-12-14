// Group g1: every def builds finite series from his unmodified scripts, and the plotted numbers equal
// direct calls of his functions (and the numbers his GIFs print).
import { describe, expect, it } from "vitest";
import type { Series } from "@/plot/contract";
import { nodeLab } from "../lab-node";
import { defaultParams, makeSpec } from "../plots";
import {
  binary,
  CLIP,
  defs,
  frameAt,
  GIF_DT,
  gifClock,
  gifFrame,
  HELD_AT,
  level6Readouts,
  MAP_CONTOURS,
  outsideScene,
  PROBE_X,
  ring200,
  SLOW,
  visuals,
} from "./g1";

const get = nodeLab([...new Set(defs.flatMap((d) => d.extraScripts ?? []))]);
// biome-ignore lint/suspicious/noExplicitAny: his globals are untyped
const g = (n: string) => get<any>(n);
const L = g("fieldLab");
const E = g("ringExperiment");
const def = (id: string) => {
  const d = defs.find((q) => q.id === id);
  if (!d) throw new Error(id);
  return d;
};
const at = (id: string, t = 0, params: Record<string, number> = {}) =>
  def(id).series(get, { ...defaultParams(def(id)), ...params }, t);
function find<K extends Series["kind"]>(ss: Series[], kind: K, label: string) {
  const s = ss.find((q) => q.kind === kind && q.label.startsWith(label));
  if (!s) throw new Error(`no ${kind} "${label}" in ${ss.map((q) => q.label).join(" | ")}`);
  return s as Extract<Series, { kind: K }>;
}
/**
 * A magnet mesh is his cylinder: every vertex within radius r of the axis through p along n and within
 * half of p along it, with the + cap's centre at p + half·n.
 */
function expectMagnet(
  mesh: Extract<Series, { kind: "mesh" }>,
  p: number[],
  n: number[],
  r: number,
  half: number,
) {
  const v = mesh.positions;
  let cap = false;
  for (let i = 0; i < v.length; i += 3) {
    const d = [0, 1, 2].map((k) => (v[i + k] as number) - (p[k] as number));
    const h = d.reduce((sum, c, k) => sum + c * (n[k] as number), 0);
    expect(Math.abs(h)).toBeLessThanOrEqual(half * (1 + 1e-5));
    expect(Math.hypot(...d.map((c, k) => c - h * (n[k] as number)))).toBeLessThanOrEqual(
      r * (1 + 1e-5) + 1e-6,
    );
    if (d.every((c, k) => Math.abs(c - half * (n[k] as number)) < 1e-6)) cap = true;
  }
  expect(cap, `${mesh.label}: + cap centre`).toBe(true);
}
const xyz = (s: Extract<Series, { kind: "points" | "line" }>, i = 0) =>
  [s.x[i], s.y[i], s.z?.[i] ?? 0] as [number, number, number];

function check(ss: Series[]) {
  expect(ss.length).toBeGreaterThan(0);
  for (const s of ss) {
    if (s.kind === "line" || s.kind === "points") {
      expect(s.x.length, s.label).toBeGreaterThan(0);
      expect(s.y.length).toBe(s.x.length);
      if (s.z) expect(s.z.length).toBe(s.x.length);
      for (const v of [...s.x, ...s.y, ...(s.z ?? [])]) expect(Number.isFinite(v), s.label).toBe(true);
    } else if (s.kind === "surface" || s.kind === "heatmap") {
      const v = s.kind === "surface" ? s.z : s.v;
      expect(v.length).toBe(s.nx * s.ny);
      expect(v.filter(Number.isFinite).length).toBeGreaterThanOrEqual(0.9 * v.length);
    } else if (s.kind === "vectors") {
      for (const v of [...s.origins, ...s.dirs]) expect(Number.isFinite(v)).toBe(true);
    }
  }
}

describe("g1 defs build from his scripts", () => {
  for (const d of defs)
    it(`${d.id} is finite at t = 0 and while playing`, () => {
      const spec = makeSpec(d, get);
      expect(spec.dims).toBe(d.dims ?? 2);
      check(spec.series);
      if (d.animate) {
        check(d.series(get, defaultParams(d), 1.7));
        const t0 = performance.now();
        for (let i = 0; i < 20; i++) d.series(get, defaultParams(d), 2 + i * 0.016);
        console.log(`${d.id}: ${((performance.now() - t0) / 20).toFixed(2)} ms/frame`);
      }
    });

  it("ids are unique and every visual points at real defs", () => {
    expect(new Set(defs.map((d) => d.id)).size).toBe(defs.length);
    expect(visuals.length).toBe(13);
    const used = new Set<string>();
    for (const v of visuals) {
      expect(v.kind).toBe("gif");
      expect(v.plots.length).toBeGreaterThan(0);
      for (const p of v.plots) {
        expect(
          defs.some((d) => d.id === p),
          p,
        ).toBe(true);
        used.add(p);
      }
    }
    // ring-nudge-spacing-error is not part of any GIF here; the pg group's drift chart uses it
    expect([...defs.map((d) => d.id)].filter((id) => !used.has(id))).toEqual(["ring-nudge-spacing-error"]);
    for (const v of visuals) {
      expect(v.shows.length, v.id).toBeGreaterThan(40);
      expect((v.live ?? "").length, v.id).toBeGreaterThan(40);
      expect((v.differences ?? []).length, v.id).toBeGreaterThan(0);
    }
  });
});

const TS = [0, 1.7, 3.3, 6.1];
/** Middle of GIF frame k (no hold before it). */
const mid = (k: number) => GIF_DT * k + GIF_DT / 2;
/** Start of GIF frame k (no hold before it): the continuous clock is exactly k there. */
const start = (k: number) => GIF_DT * k;

describe("g1 plotted values equal his functions", () => {
  it("the only control on a g1 def is the shared Resolution (a GIF has none)", () => {
    for (const d of defs) for (const p of d.params ?? []) expect(p.id, d.id).toBe("detail");
  });

  it("core-magnet-axes draws chamberLocal's core axis", () => {
    expect(g("temporalSources").defaultSpin()).toBe(2);
    for (const t of TS) {
      const ss = at("core-magnet-axes", t);
      const core = L.chamberLocal(t * SLOW, 5)[6];
      const axis = find(ss, "line", "Spin axis of the magnet");
      [0, 1, 2].forEach((k) => {
        expect(xyz(axis, 1)[k]).toBe(0.4 * core.n[k]);
        expect(xyz(axis, 0)[k]).toBe(-0.4 * core.n[k]);
      });
      // his lab viewer's cylinder: radius .r (0.01 s), 0.02 s long, along .n
      expectMagnet(find(ss, "mesh", "Core Magnet"), core.p, core.n, core.r, 0.05);
      // the chamber axis is his chamberFrame applied to z, in the same frame as chamberLocal's n
      const chamberAxis = find(ss, "line", "Chamber axis");
      const Qz = L.chamberFrame(t * SLOW, 5)([0, 0, 1]);
      [0, 1, 2].forEach((k) => {
        expect(xyz(chamberAxis, 1)[k]).toBe(0.4 * Qz[k]);
      });
      const unit = (v: number[]) => v.map((c) => c / 0.4);
      const cosAngle = (a: number[], b: number[]) => a.reduce((sum, v, k) => sum + v * (b[k] ?? 0), 0);
      expect(cosAngle(unit(xyz(axis, 1)), unit(xyz(chamberAxis, 1)))).toBeCloseTo(Math.SQRT1_2, 12);
      // the sweep: his central axis at every precession angle under the current Q, closed, 45° from the axis
      const sweep = find(ss, "line", "Sweep");
      expect(sweep.x.length).toBe(73);
      const later = t * SLOW + 0.5;
      for (const i of [0, 9, 18, 36, 54, 72]) {
        const h = i / 72 / later;
        const n = L.chamberLocal(later, 5, "traveling", h)[6].n;
        [0, 1, 2].forEach((k) => {
          expect(xyz(sweep, i)[k]).toBe(0.4 * n[k]);
        });
        expect(cosAngle(unit(xyz(sweep, i)), Qz)).toBeCloseTo(Math.SQRT1_2, 12);
      }
      [0, 1, 2].forEach((k) => {
        expect(xyz(sweep, 72)[k]).toBeCloseTo(xyz(sweep, 0)[k] ?? 0, 12);
      });
      // the current spin axis lies on the sweep: precession angle 2π·2τ, reached at h = 2τ/(τ + 0.5)
      const onCone = L.chamberLocal(later, 5, "traveling", (2 * t * SLOW) / later)[6].n;
      [0, 1, 2].forEach((k) => {
        expect(onCone[k]).toBeCloseTo(core.n[k], 12);
      });
    }
  });

  it("orbit-magnets-paths draws chamberLocal's three magnets", () => {
    for (const t of TS) {
      const ss = at("orbit-magnets-paths", t);
      const parts = L.chamberLocal(t * SLOW, 5);
      ["XY", "YZ", "ZX"].forEach((name, i) => {
        expect(parts[7 + i].plane).toBe(i);
        expectMagnet(
          find(ss, "mesh", `${name} electromagnet`),
          parts[7 + i].p,
          parts[7 + i].n,
          parts[7 + i].r,
          0.05,
        );
        const orbit = find(ss, "line", `${name} orbit`);
        // the loop is closed, passes through the magnet, and stays at his .track from the center
        xyz(orbit, 0).forEach((v, k) => {
          expect(v).toBeCloseTo(parts[7 + i].p[k], 12);
        });
        xyz(orbit, orbit.x.length - 1).forEach((v, k) => {
          expect(v).toBeCloseTo(parts[7 + i].p[k], 12);
        });
        for (const j of [10, 40, 70])
          expect(Math.hypot(...xyz(orbit, j))).toBeCloseTo(parts[7 + i].track, 12);
      });
      // the Core Magnet is the same object, drawn the same way, as in "Start with the Core Magnet"
      expectMagnet(find(ss, "mesh", "Core Magnet"), parts[6].p, parts[6].n, parts[6].r, 0.05);
      expect(find(ss, "mesh", "Core Magnet").positions).toEqual(
        find(at("core-magnet-axes", t), "mesh", "Core Magnet").positions,
      );
    }
  });

  it("time-chamber-ten-parts draws chamberLocal's ten parts with the GIF's legend", () => {
    for (const t of TS) {
      const ss = at("time-chamber-ten-parts", t);
      const parts = L.chamberLocal(t * SLOW, 5);
      const masses = find(ss, "points", "6 heavy masses");
      expect(masses.x.length).toBe(6);
      for (let i = 0; i < 6; i++) expect(xyz(masses, i)).toEqual(parts[i].p);
      // the magnets are the same cylinders as in the first two steps
      for (let i = 0; i < 3; i++) {
        const m = parts[7 + i];
        expectMagnet(find(ss, "mesh", `Outer electromagnet ${m.plane + 1}`), m.p, m.n, m.r, 0.05);
      }
      expectMagnet(find(ss, "mesh", "1 central magnet"), parts[6].p, parts[6].n, parts[6].r, 0.05);
      // 9 orbit loops (6 masses, 3 magnets)
      const lines = ss.filter((s) => s.kind === "line");
      expect(lines.length).toBe(9);
      // each mass loop passes through its mass and keeps its distance from the center
      lines.slice(0, 6).forEach((loop, i) => {
        xyz(loop, 0).forEach((v, k) => {
          expect(v).toBeCloseTo(parts[i].p[k], 12);
        });
        expect(Math.hypot(...xyz(loop, 33))).toBeCloseTo(Math.hypot(...parts[i].p), 12);
      });
    }
  });

  it("time-cube-corners and six-cube-network draw his placements", () => {
    for (const t of TS) {
      const corners = find(at("time-cube-corners", t), "points", "A chamber at each corner");
      expect(corners.x.length).toBe(8);
      L.cubePlacements(t).forEach((p: { c: number[] }, i: number) => {
        expect(xyz(corners, i)).toEqual(p.c);
      });
      // at rest (t = 0) every stroke of the edge path is a real cube edge: exactly one coordinate changes
      const edges = find(at("time-cube-corners", 0), "line", "One cube");
      for (let i = 1; i < edges.x.length; i++)
        expect([0, 1, 2].filter((k) => xyz(edges, i)[k] !== xyz(edges, i - 1)[k]).length).toBe(1);
      const all = L.placements({ level: 3, layout: "research" }, t);
      const ss = at("six-cube-network", t);
      const net = find(ss, "points", "A chamber at each corner");
      expect(net.x.length).toBe(48);
      all.forEach((p: { c: number[] }, i: number) => {
        expect(xyz(net, i)).toEqual(p.c);
      });
      expect(ss.filter((s) => s.label.startsWith("Cube ")).length).toBe(6);
    }
  });

  it("layered-lattice-cutaway draws inspectionData's sites and two circles", () => {
    const I = g("inspectionData");
    const ss = at("layered-lattice-cutaway");
    const inner = find(ss, "points", "Inner band");
    const outer = find(ss, "points", "Outer band");
    expect(inner.x.length).toBe(144);
    expect(outer.x.length).toBe(246);
    const innerSites = I.sites.filter((s: { inner: boolean }) => s.inner);
    const outerSites = I.sites.filter((s: { inner: boolean }) => !s.inner);
    for (const i of [0, 71, 143]) expect(xyz(inner, i)).toEqual(innerSites[i].p);
    for (const i of [0, 100, 245]) expect(xyz(outer, i)).toEqual(outerSites[i].p);
    expect(find(ss, "line", "Cavity").x[0]).toBe(I.inner);
    expect(find(ss, "line", "Band boundary").x[0]).toBe(I.boundary);
    expect(ss.length).toBe(4);
  });

  it("plays the GIFs' clocks continuously: moving parts are his functions at the in-between phase", () => {
    // exactly k at a frame's start, k + ½ halfway through an unheld frame, held through a hold
    expect(gifClock(start(20), 80)).toBe(20);
    expect(gifClock(mid(20), 80)).toBeCloseTo(20.5, 9);
    expect(gifClock(0.3, 90, { 0: 0.65 }, false)).toBe(0);
    expect(gifClock(0.62, 90, { 0: 0.65 }, false)).toBeCloseTo(0.5, 9);
    expect(gifClock(4.79, 80)).toBeCloseTo(79 + 0.5 / 0.6, 6); // loops run on to n (= frame 0)
    expect(gifClock(4.79, 80, {}, false)).toBe(79); // sweeps stop on their last frame
    const c5 = binary(get);
    const cfg = L.configuration(5, 0);
    const { c } = ring200(get);
    const O = g("orbitLab");
    const k8 = O.kerr(8, 0, 0, 1.98847e40);
    for (const t of [0.013, 0.77, 2.345, 4.111]) {
      const u80 = gifClock(t, 80);
      expect(Number.isInteger(u80)).toBe(false);
      const wells = find(at("moving-temporal-wells", t), "points", "Orbiting lattices");
      expect(xyz(wells, 0)).toEqual(L.snapshot(c5, (2 * u80) / 80).bodies[0].p);
      const pot = find(at("binary-potential-wells", t), "points", "The two bodies");
      expect(xyz(pot, 1)).toEqual(L.snapshot(cfg, (2 * gifClock(t, 70)) / 70).bodies[1].p);
      const bal = find(at("binary-orbit-balance", t), "points", "Two spherical");
      expect([bal.x[0], bal.y[0]]).toEqual(L.snapshot(cfg, (2 * u80) / 80).bodies[0].p.slice(0, 2));
      const bh = find(at("black-hole-clock-orbit", t), "points", "Clock");
      expect(bh.x[0]).toBe(4 * k8.position((u80 / 80) * k8.cycle)[0]);
      const ring = find(at("time-ring-clock-spots", t), "points", "Planet-sized");
      const planets = L.snapshot(c, (c.count * gifClock(t, 81, {}, false)) / 80).bodies.filter(
        (b: { type: string }) => b.type === "planet",
      );
      expect(xyz(ring, 3)).toEqual(planets[3].p);
      const trace = find(at("well-passes-clock-trace", t), "points", "Fixed clock");
      const f = gifClock(t, 90) / 90;
      expect(trace.y[0]).toBe(3600e9 * L.gravity(c5, L.snapshot(c5, 2 * f), 9e7, 0, 0));
      const nudge = frameAt(
        E.smallerCases.find((q: { key: string }) => q.key === "gravity"),
        (18 * gifClock(t, 71, { 70: 0.6 }, false)) / 70,
      );
      const card = find(at("ring-nudge-gravity-alone", t), "points", "Gravity alone");
      expect([card.x[2], card.y[2]]).toEqual(nudge.positions[2]);
    }
  });

  it("Resolution keeps his 1× grid nodes and adds his function's values between them", () => {
    for (const [id, kind, n] of [
      ["moving-temporal-wells", "surface", 97],
      ["well-passes-clock-map", "heatmap", 121],
      ["binary-potential-wells", "surface", 81],
    ] as const) {
      const one = at(id, 1.234).find((s) => s.kind === kind) as Extract<
        Series,
        { kind: "surface" | "heatmap" }
      >;
      const two = at(id, 1.234, { detail: 2 }).find((s) => s.kind === kind) as typeof one;
      expect(one.nx, id).toBe(n);
      expect(two.nx).toBe(2 * n - 1);
      const v1 = one.kind === "surface" ? one.z : one.v;
      const v2 = two.kind === "surface" ? two.z : two.v;
      for (const [i, j] of [
        [0, 0],
        [7, 5],
        [n - 1, one.ny - 1],
      ] as [number, number][])
        expect(v2[2 * j * two.nx + 2 * i], id).toBe(v1[j * one.nx + i]);
    }
    expect(find(at("core-magnet-axes", 0, { detail: 2 }), "line", "Sweep").x.length).toBe(145);
    expect(find(at("orbit-magnets-paths", 0, { detail: 4 }), "line", "XY orbit").x.length).toBe(385);
    expect(find(at("well-passes-clock-trace", 0, { detail: 2 }), "line", "Lag over").x.length).toBe(401);
  });

  it("plays on the GIFs' clocks", () => {
    // 80 frames of 0.06 s; frame k is on screen from 0.06·k
    expect(gifFrame(0, 80)).toBe(0);
    expect(gifFrame(mid(20), 80)).toBe(20);
    expect(gifFrame(4.8 + mid(3), 80)).toBe(3);
    // 05-clock-perspectives: first frame held 0.65 s, last 1.35 s, 7.28 s in all
    const holds = { 0: 0.65, 89: 1.35 };
    expect(gifFrame(0.6, 90, holds)).toBe(0);
    expect(gifFrame(0.68, 90, holds)).toBe(1);
    expect(gifFrame(7.2, 90, holds)).toBe(89);
    expect(gifFrame(7.3, 90, holds)).toBe(0);
    // chamber scenes: one turn of his 2 Hz precession per 4.8 s loop
    expect(4.8 * SLOW).toBeCloseTo(0.5, 12);
  });

  it("moving-temporal-wells is fieldLab.gravity on his binary and prints the GIF's numbers", () => {
    const c5 = binary(get);
    expect(c5.m).toBe(7.615178607309e24);
    expect(L.configuration(5, 0).m).not.toBe(c5.m); // his cached config is not mutated
    const lag = (k: number, x: number, y: number) =>
      3600e9 * L.gravity(c5, L.snapshot(c5, (2 * k) / 80), x, y, 0);
    // the GIF's frames: in line (509) at k = 0 and 40, broadside (429) at 20 and 60, 508 at 79
    for (const [k, text] of [
      [0, "509"],
      [20, "429"],
      [40, "509"],
      [60, "429"],
      [79, "508"],
    ] as const) {
      const ss = at("moving-temporal-wells", start(k));
      const bary = find(ss, "points", "Fixed barycenter");
      const outer = find(ss, "points", "Fixed outer clock");
      expect(xyz(bary, 0)).toEqual([0, 0, 0]);
      expect(-xyz(bary, 1)[2]).toBe(lag(k, 0, 0));
      expect(-xyz(bary, 1)[2]).toBeCloseTo(1357.24, 1);
      expect(bary.label).toBe("Fixed barycenter 1,357 ns/h");
      expect(xyz(outer, 1)[0]).toBe(PROBE_X);
      expect(-xyz(outer, 1)[2]).toBe(lag(k, 9e7, 0));
      expect(outer.label).toBe(`Fixed outer clock ${text} ns/h`);
      const surf = find(ss, "surface", "Clock rates in a fixed view");
      // node (i, j) = (60, 24): x = -1.2e8 + 60 * 2.5e6, y = -0.8e8 + 24 * 2.5e6; values are not clipped
      expect(surf.z[24 * 97 + 60]).toBe(Math.fround(-lag(k, 3e7, -2e7)));
      expect(surf.z[32 * 97 + 48]).toBeCloseTo(-1357.24, 1);
      expect(surf.z[32 * 97 + 84]).toBe(Math.fround(-lag(k, 9e7, 0)));
      const bodies = find(ss, "points", "Orbiting lattices");
      expect(xyz(bodies, 1)).toEqual(L.snapshot(c5, (2 * k) / 80).bodies[1].p);
    }
    // at k = 0 the node (60, 32) is a planet's center: his full depth, below the old 2,500 clip
    const z0 = find(at("moving-temporal-wells", 0), "surface", "Clock rates").z;
    expect(z0[32 * 97 + 60]).toBe(Math.fround(-lag(0, 3e7, 0)));
    expect(z0[32 * 97 + 60]).toBeLessThan(-CLIP);
    expect(Math.min(...z0)).toBe(z0[32 * 97 + 60]);
    expect(def("moving-temporal-wells").axes.z?.range).toBeUndefined();
  });

  it("well-passes-clock trace and map are the same gravity sweep on the GIF's 90 frames", () => {
    const c5 = binary(get);
    const lag = (f: number, x: number, y: number) => 3600e9 * L.gravity(c5, L.snapshot(c5, 2 * f), x, y, 0);
    const tr = find(at("well-passes-clock-trace"), "line", "Lag over one orbit");
    Array.from(tr.x).forEach((f, i) => {
      expect(tr.y[i]).toBe(lag(f, 9e7, 0));
    });
    expect(tr.y[0]).toBeCloseTo(508.96, 2);
    expect(tr.y[50]).toBeCloseTo(429.2, 2);
    expect(tr.y[100]).toBeCloseTo(508.96, 2);
    expect(tr.y[150]).toBeCloseTo(429.2, 2);
    // the GIF's corner readout, frame by frame (read off temporal-rate-wave.gif)
    for (const [k, text] of [
      [0, "509"],
      [1, "508"],
      [10, "470"],
      [22, "429"],
      [26, "433"],
      [45, "509"],
      [67, "429"],
      [80, "470"],
      [84, "492"],
      [89, "508"],
    ] as const) {
      const ss = at("well-passes-clock-trace", start(k));
      const mark = find(ss, "points", "Fixed clock");
      expect(mark.label).toBe(`Fixed clock ${text} ns/h`);
      expect(mark.x[0]).toBe(k / 90);
      expect(mark.y[0]).toBe(lag(k / 90, 9e7, 0));
      const drop = find(ss, "line", "Marker");
      expect([drop.y[0], drop.y[1]]).toEqual([420, mark.y[0]]);
      const sofar = find(ss, "line", "Lag so far");
      expect(sofar.x[sofar.x.length - 1]).toBe(k / 90);
      expect(sofar.y[0]).toBe(tr.y[0]);
    }
    for (const k of [0, 17, 45, 70]) {
      const ss = at("well-passes-clock-map", start(k));
      const map = find(ss, "heatmap", "Clock lag");
      const f = k / 90;
      // node (i, j) = (90, 60): x = -1.2e8 + 90 * 2e6 = 6e7, y = 0
      expect(map.v[60 * 121 + 90]).toBe(Math.fround(lag(f, 6e7, 0)));
      expect(map.v[20 * 121 + 10]).toBe(Math.fround(lag(f, -1e8, -8e7)));
      expect(map.v[60 * 121 + 60]).toBeCloseTo(1357.24, 1);
      expect(map.contours).toEqual(MAP_CONTOURS);
      expect(map.range).toEqual([0, CLIP]);
      const bodies = find(ss, "points", "Orbiting lattices");
      const sc = L.snapshot(c5, 2 * f);
      expect([bodies.x[0], bodies.y[0]]).toEqual(sc.bodies[0].p.slice(0, 2));
      expect(find(ss, "points", "Fixed clock").x[0]).toBe(9e7);
    }
    // values are not clipped: a planet's center at k = 0 (node (74, 60), x = 2.8e7) is above the colour top
    expect(find(at("well-passes-clock-map", 0), "heatmap", "Clock lag").v[60 * 121 + 74]).toBeGreaterThan(
      CLIP,
    );
    // the estimated levels are where the GIF's lines cross its axes in frame 0 (±1 px = 8e5 m)
    const px = 9e7 / 112;
    expect(lag(0, 124 * px, 0)).toBeCloseTo(450, -1);
    expect(lag(0, 0, 107 * px)).toBeCloseTo(450, -1);
    expect(lag(0, 94.5 * px, 0)).toBeCloseTo(635, -1);
    expect(lag(0, 74.5 * px, 0)).toBeGreaterThan(900);
    expect(lag(0, 0, 40.5 * px)).toBeLessThan(930);
    expect(lag(0, 61.5 * px, 0)).toBeCloseTo(1305, -1);
    expect(lag(0, 0, 8.5 * px)).toBeCloseTo(1323, -1);
  });

  it("binary-potential-wells uses his native Level 5 binary, unclipped, on the GIF's 70 frames", () => {
    const cfg = L.configuration(5, 0);
    for (const k of [0, 17, 35, 69]) {
      const ss = at("binary-potential-wells", start(k));
      const surf = find(ss, "surface", "Binary gravitational potential");
      const sc = L.snapshot(cfg, (2 * k) / 70);
      // node (i, j) = (40, 40) is the barycenter; (60, 16): x = 3.5e7, y = -4.2e7
      expect(surf.z[40 * 81 + 40]).toBe(Math.fround(-3600e9 * L.gravity(cfg, sc, 0, 0, 0)));
      expect(surf.z[40 * 81 + 40]).toBeCloseTo(-1026.57, 1);
      expect(surf.z[16 * 81 + 60]).toBe(Math.fround(-3600e9 * L.gravity(cfg, sc, 3.5e7, -4.2e7, 0)));
      const bodies = find(ss, "points", "The two bodies");
      expect(xyz(bodies, 1)).toEqual(sc.bodies[1].p);
      const b = sc.bodies[0].p;
      expect(xyz(find(ss, "line", "Stem 1"), 1)[2]).toBe(-3600e9 * L.gravity(cfg, sc, b[0], b[1], 0));
    }
    expect(def("binary-potential-wells").axes.z?.range).toBeUndefined();
  });

  it("binary-orbit-balance draws snapshot bodies; black-hole-clock-orbit draws kerr; both on 80 frames", () => {
    const cfg = L.configuration(5, 0);
    const O = g("orbitLab");
    const k = O.kerr(8, 0, 0, 1.98847e40);
    for (const n of [0, 20, 40, 61]) {
      const ss = at("binary-orbit-balance", start(n));
      const bodies = find(ss, "points", "Two spherical-average lattices");
      const sc = L.snapshot(cfg, (2 * n) / 80);
      for (const i of [0, 1]) expect([bodies.x[i], bodies.y[i]]).toEqual(sc.bodies[i].p.slice(0, 2));
      expect(find(ss, "line", "Shared orbit").x[0]).toBe(cfg.r);
      const pull = find(ss, "vectors", "Inward pull");
      const [dx, dy, ox, oy] = [pull.dirs[0], pull.dirs[1], pull.origins[0], pull.origins[1]] as number[] as [
        number,
        number,
        number,
        number,
      ];
      expect(dx * ox + dy * oy).toBeLessThan(0);

      const bh = at("black-hole-clock-orbit", start(n));
      const clock = find(bh, "points", "Clock");
      const p = k.position((n / 80) * k.cycle);
      expect(clock.x[0]).toBe(4 * p[0]);
      expect(clock.y[0]).toBe(4 * p[1]);
      expect(find(bh, "line", "Event horizon at 1 horizon radius").x[0]).toBe(1);
      expect(find(bh, "line", "Stability boundary").label).toBe("Stability boundary at 3");
      expect(find(bh, "line", "Example clock orbit").label).toBe("Example clock orbit at 4");
    }
    // the GIF: half an orbit at frame 40, the two lattices have swapped sides
    const b0 = find(at("binary-orbit-balance", 0), "points", "Two spherical");
    const b40 = find(at("binary-orbit-balance", start(40)), "points", "Two spherical");
    expect(b40.x[0]).toBeCloseTo(b0.x[1] as number, 0);
    expect(O.kerr(5.99, 0, 0, 1.98847e40).stable).toBe(false);
    expect(O.kerr(6.01, 0, 0, 1.98847e40).stable).toBe(true);
    expect(O.kerr(2, 0, 0, 1.98847e40)).toBe(null); // his horizon for spin 0, in GM/c²
  });

  it("two-clocks-same-trip is kerr(8, 0, 0).meanLoss and prints the GIF's pairs at the GIF's frames", () => {
    const loss = g("orbitLab").kerr(8, 0, 0, 1.98847e40).meanLoss;
    // frame k shows 10·k/89 distant seconds; frame 0 is held 0.65 s, frame 89 1.35 s
    const tAt = (k: number) => (k === 0 ? 0.3 : 0.65 + GIF_DT * (k - 1));
    for (const [k, far, carried] of [
      [0, "0.00", "0.00"],
      [23, "2.58", "2.04"],
      [46, "5.17", "4.09"],
      [69, "7.75", "6.13"],
      [89, "10.00", "7.91"],
    ] as const) {
      const ss = at("two-clocks-same-trip", tAt(k));
      const a = find(ss, "line", "Distant reference clock");
      const b = find(ss, "line", "Clock carried by the traveler");
      expect(a.label).toBe(`Distant reference clock ${far} s elapsed on this clock`);
      expect(b.label).toBe(`Clock carried by the traveler ${carried} s elapsed on this clock`);
      const d = (10 * k) / 89;
      const tau = d * (1 - loss);
      // hands: one turn per 10 s, from 12 o'clock, clockwise
      expect((b.x[1] as number) - (b.x[0] as number)).toBeCloseTo(
        0.8 * Math.sin((2 * Math.PI * tau) / 10),
        9,
      );
      expect(b.y[1]).toBeCloseTo(0.8 * Math.cos((2 * Math.PI * tau) / 10), 9);
      expect(a.y[1]).toBeCloseTo(0.8 * Math.cos((2 * Math.PI * d) / 10), 9);
    }
    expect(find(at("two-clocks-same-trip", 7.2), "line", "Clock carried").label).toContain("7.91 s"); // hold
    expect(find(at("two-clocks-same-trip", 7.3), "line", "Clock carried").label).toContain("0.00 s"); // loop
    expect(find(at("two-clocks-same-trip"), "points", "Dial marks").x.length).toBe(24);
  });

  it("ring-nudge cards read ringExperiment's frames and print the GIF's readouts frame by frame", () => {
    const runOf = (key: string) => E.smallerCases.find((c: { key: string }) => c.key === key);
    expect(E.smallerNudgeKm).toBe(30);
    // read off magnetic-feedback.gif: frame k, gravity card, feedback card (frame k is at orbit 18·k/70)
    const gif: [number, string, string, string][] = [
      [0, "0.01% · Orbits 0.00", "0.01% · Orbits 0.00", "0.00"],
      [1, "0.06% · Orbits 0.26", "0.06% · Orbits 0.26", "0.26"],
      [18, "0.78% · Orbits 4.63", "0.68% · Orbits 4.63", "4.63"],
      [36, "4.52% · Orbits 9.26", "1.04% · Orbits 9.26", "9.26"],
      [54, "52% · Orbits 13.89", "1.72% · Orbits 13.89", "13.89"],
      [55, "87% · Orbits 14.14", "1.33% · Orbits 14.14", "14.14"],
      [56, "95% · Two planets touch at 14.17 orbits", "1.29% · Orbits 14.40", "14.40"],
      [70, "95% · Two planets touch at 14.17 orbits", "1.12% · Orbits 18.00", "18.00"],
    ];
    for (const [k, grav, ideal] of gif) {
      expect(find(at("ring-nudge-gravity-alone", start(k)), "points", "Gravity alone").label).toBe(
        `Gravity alone · Spacing error ${grav}`,
      );
      expect(find(at("ring-nudge-magnetic-feedback", start(k)), "points", "Idealized").label).toBe(
        `Idealized magnetic feedback · Spacing error ${ideal}`,
      );
    }
    // the last frame is held 0.6 s, then the loop starts again
    expect(find(at("ring-nudge-gravity-alone", 4.75), "points", "Gravity alone").label).toContain("14.17");
    expect(find(at("ring-nudge-gravity-alone", 4.8 + 1e-6), "points", "Gravity alone").label).toContain(
      "Orbits 0.00",
    );
    for (const [id, key, name] of [
      ["ring-nudge-gravity-alone", "gravity", "Gravity alone"],
      ["ring-nudge-magnetic-feedback", "ideal", "Idealized magnetic feedback"],
    ] as const) {
      const run = runOf(key);
      // frame 35 is orbit 9, his stored frame 432; frames 7 and 21 fall between stored frames
      for (const k of [0, 7, 21, 35]) {
        const ss = at(id, start(k));
        const o = (18 * k) / 70;
        const fr = frameAt(run, o);
        const planets = find(ss, "points", name);
        for (let n = 0; n < 7; n++) {
          expect(planets.x[n]).toBe(fr.positions[n][0]);
          expect(planets.y[n]).toBe(fr.positions[n][1]);
        }
        const center = find(ss, "points", "Central body");
        expect(center.x[0]).toBe(fr.positions[7][0]);
        const slots = find(ss, "points", "Each planet's assigned slot");
        expect([slots.x[3], slots.y[3]]).toEqual(E.nominal[3]);
      }
      const p35 = find(at(id, start(35)), "points", name);
      expect(p35.x[2]).toBeCloseTo(run.frames[432].positions[2][0], 9);
    }
    const g0 = runOf("gravity");
    expect(g0.summary.endOrbits).toBeCloseTo(14.17, 2);
    const err = at("ring-nudge-spacing-error", start(35));
    const line = find(err, "line", "Gravity alone");
    for (const i of [0, 100, 500]) {
      expect(line.y[i]).toBe(g0.frames[i].errorPct);
      expect(line.x[i]).toBe(g0.frames[i].orbit);
    }
    expect(find(err, "line", "Magnetic feedback").label).toBe("Magnetic feedback, ends at 18.00 orbits");
    expect(find(err, "points", "Gravity alone now").y[0]).toBeCloseTo(g0.frames[432].errorPct, 12);
  });

  it("time-ring-clock-spots prints 14.4, 24.0 and 68.3 µs/h: gravity for two, his page for the rider", () => {
    const { c, k } = ring200(get);
    expect(k).toBeCloseTo(200, 9);
    expect(c.m).toBe(E.latticeMassKg);
    expect(L.configuration(6, 0).m).not.toBe(c.m);
    const s0 = L.snapshot(c, 0);
    const q = c.primaryRadius * (1 + 1e-7);
    const direct = {
      held: 3600e6 * L.gravity(c, s0, c.r + c.bodyRadius + 1e7, 0, 0),
      core: 3600e6 * L.gravity(c, s0, q * Math.cos(Math.PI / 7), q * Math.sin(Math.PI / 7), 0),
    };
    expect(direct.held).toBeCloseTo(14.418, 2);
    expect(direct.core).toBeCloseTo(68.342, 2);
    // his own page's readouts for the three spots (four digits)
    const page = level6Readouts(get);
    expect(page.exterior6?.rate).toBe("14.42 µs per distant hour");
    expect(page.rider6?.rate).toBe("23.95 µs per distant hour");
    expect(page.core6?.rate).toBe("68.34 µs per distant hour");
    expect(page.rider6?.ratio).toBe("1 − 6.654×10⁻⁹");
    expect(page.rider6?.usPerHour).toBeCloseTo(3600e6 * 6.654e-9, 9);
    expect(direct.held).toBeCloseTo(page.exterior6?.usPerHour ?? 0, 1);
    expect(direct.core).toBeCloseTo(page.core6?.usPerHour ?? 0, 1);
    // the page is left as it was (level 1, orbit paused)
    const P = get<(e: string) => string>(
      "page:research-archive/temporal-field-tests/orbital-levels/time_machine.html",
    );
    expect(P("document.getElementById('level').value")).toBe("1");
    expect(P("document.getElementById('orbitHierarchyPlay').textContent")).toBe("Play orbit");
    // one orbit in 80 frames (the GIF's 81st frame closes the loop)
    for (const n of [0, 20, 40, 61, 80]) {
      const ss = at("time-ring-clock-spots", start(n));
      expect(find(ss, "points", "Held outside a planet").label).toBe("Held outside a planet 14.4 µs/h");
      expect(find(ss, "points", "Standing on a planet").label).toBe("Standing on a planet 24.0 µs/h");
      expect(find(ss, "points", "On the central mass").label).toBe("On the central mass 68.3 µs/h");
      const sc = L.snapshot(c, (7 * n) / 80);
      const planets = find(ss, "points", "Planet-sized lattices");
      expect(planets.x.length).toBe(7);
      const p0 = sc.bodies.filter((b: { type: string }) => b.type === "planet")[0].p;
      expect(xyz(planets, 0)).toEqual(p0);
      // the held clock rides 10,000 km above planet 1, on the line from the center through it
      const held = xyz(find(ss, "points", "Held outside a planet"));
      expect(Math.hypot(...held) - Math.hypot(...xyz(planets, 0))).toBeCloseTo(c.bodyRadius + 1e7, 3);
      expect(held[0] * p0[1] - held[1] * p0[0]).toBeCloseTo(0, -3);
      // the central-mass clock stays at one spot
      expect(xyz(find(ss, "points", "On the central mass"))).toEqual([
        q * Math.cos(Math.PI / 7),
        q * Math.sin(Math.PI / 7),
        0,
      ]);
    }
    // frame 40: planet 1 is half way round
    const p40 = xyz(find(at("time-ring-clock-spots", start(40)), "points", "Planet-sized"));
    expect(p40[0]).toBeCloseTo(-c.r, -2);
    expect(find(at("time-ring-clock-spots"), "points", "Center").label).toBe("Center: 200 planets");
  });

  it("held-clock plots are fieldLab.gravity on his feedback run and print the GIF's 4.870 µs and 2.1 ns/h", () => {
    const run = E.smallerCases.find((c: { key: string }) => c.key === "ideal");
    expect(HELD_AT * E.radiusKm).toBe(600000);
    const lagOf = (fr: { positions: number[][]; orbit: number }) =>
      L.gravity({ kind: "ring" }, outsideScene(get, fr), 6e8, 0, 0);
    expect(3600e9 * lagOf(run.frames[0])).toBeCloseTo(4870.4025, 3);
    const all = run.frames.map((f: { positions: number[][]; orbit: number }) => lagOf(f));
    const mean = all.reduce((p: number, q: number) => p + q, 0) / all.length;
    expect(3600e9 * (Math.max(...all) - Math.min(...all))).toBeCloseTo(2.088, 2);
    // frame k is at orbit 18·k/79; the GIF prints "Orbit x of 18" and the drag (these frames agree in every digit)
    for (const [k, drag, orbit] of [
      [0, "4.870", "0.0"],
      [1, "4.869", "0.2"],
      [30, "4.870", "6.8"],
      [44, "4.870", "10.0"],
      [79, "4.870", "18.0"],
    ] as const) {
      const o = (18 * k) / 79;
      const fr = frameAt(run, o);
      const ss = at("held-clock-outside-ring", start(k));
      const a = o * run.rotation * L.TAU;
      const planets = find(ss, "points", "Seven planet-sized lattices");
      const [x, y] = fr.positions[2] as [number, number];
      expect(planets.x[2]).toBeCloseTo((x * Math.cos(a) - y * Math.sin(a)) * 3e8, 3);
      expect(planets.y[2]).toBeCloseTo((x * Math.sin(a) + y * Math.cos(a)) * 3e8, 3);
      expect(find(ss, "points", "Central mass, 136 lattices").x.length).toBe(1);
      const held = find(ss, "points", "Held clock");
      expect(held.label).toBe("Held clock, 600,000 km out");
      expect(held.x[0]).toBe(6e8);

      const now = lagOf(fr);
      expect((3600e6 * now).toFixed(3)).toBe(drag);
      const line = find(at("held-clock-wobble", start(k)), "line", "Temporal drag per distant hour");
      expect(line.label).toBe(
        `Temporal drag per distant hour ${drag} µs · Wobble over the last orbit · Peak to peak: about 2.1 ns/h · Orbit ${orbit} of 18`,
      );
      expect(line.y[line.y.length - 1]).toBeCloseTo(3600e9 * (now - mean), 9);
    }
    // His material: at frame 11 the GIF prints 4.868, his run gives 4.869 (see the visual's differences)
    expect((3600e6 * lagOf(frameAt(run, (18 * 11) / 79))).toFixed(3)).toBe("4.869");
    // the strip: 192 blended frames per orbit; after the first orbit it spans the last orbit
    const strip = find(at("held-clock-wobble", start(44)), "line", "Temporal drag");
    const o44 = (18 * 44) / 79;
    expect(strip.x.length).toBe(193);
    expect(strip.x[0]).toBeGreaterThanOrEqual(-1 - 1e-9);
    for (const i of [0, 96, 191]) {
      const v = (strip.x[i] as number) + o44;
      expect(Math.abs(v * 192 - Math.round(v * 192))).toBeLessThan(1e-6);
      expect(strip.y[i]).toBeCloseTo(3600e9 * (lagOf(frameAt(run, v)) - mean), 9);
    }
    // a stored frame inside the window agrees with his stored lag
    const j = Math.ceil((o44 - 0.5) * 48);
    const at48 = Array.from(strip.x).findIndex((v) => Math.abs((v as number) + o44 - j / 48) < 1e-9);
    expect(strip.y[at48]).toBeCloseTo(3600e9 * (all[j] - mean), 9);
    // the first orbit fills the strip from its left edge, as in the GIF
    const early = find(at("held-clock-wobble", start(2)), "line", "Temporal drag");
    expect(early.x[0]).toBeCloseTo(-1, 9);
    expect(early.x[early.x.length - 1]).toBeCloseTo((18 * 2) / 79 - 1, 9);
  });
});
