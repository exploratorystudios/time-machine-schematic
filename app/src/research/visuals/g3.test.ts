// g3 plots carry Austin's numbers: each def runs against his unmodified lab scripts in a node vm and
// is compared with direct calls of his functions and with the numbers his GIFs print.
import { describe, expect, it } from "vitest";
import type { Series } from "@/plot/contract";
import { nodeLab } from "../lab-node";
import type { PlotDef } from "../plot-def";
import { defaultParams, makeSpec } from "../plots";
import { beamNs, defs, perWattText, visuals } from "./g3";

const get = nodeLab([...new Set(defs.flatMap((d) => d.extraScripts ?? []))]);
// biome-ignore lint/suspicious/noExplicitAny: his globals are untyped
const g = (n: string) => get<any>(n);
const byId = new Map(defs.map((d) => [d.id, d]));
const def = (id: string) => byId.get(id) as PlotDef;
const draw = (id: string, params: Record<string, number> = {}, t = 0) =>
  def(id).series(get, { ...defaultParams(def(id)), ...params }, t);

function checkSeries(id: string, series: Series[]) {
  expect(series.length, id).toBeGreaterThan(0);
  for (const s of series) {
    if (s.kind === "line" || s.kind === "points") {
      expect(s.x.length, `${id} ${s.label}`).toBeGreaterThan(0);
      expect(s.y.length).toBe(s.x.length);
      if (s.z) expect(s.z.length).toBe(s.x.length);
      for (const v of [...s.x, ...s.y, ...(s.z ?? [])])
        expect(Number.isFinite(v), `${id} ${s.label}`).toBe(true);
    } else if (s.kind === "surface" || s.kind === "heatmap") {
      const v = s.kind === "surface" ? s.z : s.v;
      expect(v.length).toBe(s.nx * s.ny);
      expect(v.filter((w) => Number.isFinite(w)).length, `${id} ${s.label}`).toBeGreaterThanOrEqual(
        0.9 * v.length,
      );
    }
  }
}
type XY = Extract<Series, { kind: "line" | "points" }>;
type Grid = Extract<Series, { kind: "surface" | "heatmap" }>;
const xy = (s: Series[], i: number) => s[i] as XY;
const gridOf = (s: Series[], i: number) => s[i] as Grid;
const values = (s: Grid) => (s.kind === "surface" ? s.z : s.v);

const L = () => g("fieldLab");
const CORE = [24, 0, 0];
const crystalA = {
  pattern: "sc",
  unit: "point",
  spacing: 2.818,
  radius: 11,
  cavity: 0.5,
  strength: "5",
  frequency: 50e6,
  geometry: "disk",
  cancel: "off",
  coupling: "energy",
  design: "none",
  lasers: "standard",
  stasis: { set: "cube8", phasing: "bright", outer: "none", arms: "off", outerDistance: 21 },
};
const dish = () =>
  g("emittedPulse").model({ geometry: "dish", timing: "focus", frequency: 50e6, coupling: "linear" }, L().C);
const sw = g("createStasisWave")(g("fieldLab"), g("emittedPulse"), g("temporalCrystal"));
const sitesA = () =>
  g("temporalCrystal").build({
    pattern: "sc",
    spacing: 2.818,
    radius: 11,
    cavity: 0.5,
    unit: "point",
    center: CORE,
  });
// crystalSolve of lab/viewer.js:1268-1277 with the toolkit defaults, written out as direct calls.
function oneBeam(f: number) {
  const one = { strength: "5", unit: "point" };
  const beam = g("emittedPulse").model(
    { geometry: "disk", timing: "focus", frequency: f, coupling: "square", cancel: "off" },
    L().C,
  );
  const k = (L().TAU * f) / L().C;
  const sites = g("temporalCrystal").build({
    pattern: "sc",
    spacing: 3.16,
    radius: 11,
    cavity: 1.24,
    unit: "point",
    center: CORE,
  });
  const sol = g("temporalCrystal").solve(sites, k, sw.scatteringStrength(one, k), beam.steadyWave);
  const sq = (v: number[]) => (v[0] ?? 0) ** 2 + (v[1] ?? 0) ** 2;
  return { sites, sol, core: sq(sol.field(CORE)) / sq(beam.steadyWave(CORE)) };
}

describe("g3 structure", () => {
  it("every def is drawn by a visual, every visual plot exists, ids are unique", () => {
    expect(new Set(defs.map((d) => d.id)).size).toBe(defs.length);
    expect(visuals.length).toBe(13);
    const used = new Set(visuals.flatMap((v) => v.plots));
    for (const d of defs) expect(used.has(d.id), d.id).toBe(true);
    for (const p of used) expect(byId.has(p), p).toBe(true);
    for (const v of visuals) {
      if (v.status !== "live") expect(v.reason).toBeTruthy();
      expect(v.shows.length, v.id).toBeGreaterThan(40);
      expect(v.live?.length ?? 0, v.id).toBeGreaterThan(40);
      expect(v.differences?.length ?? 0, v.id).toBeGreaterThan(0);
      // a "value" difference may stay only when its cause is in his material
      for (const d of v.differences ?? [])
        if (d.severity === "value")
          expect(d.text.startsWith("His material:"), `${v.id}: ${d.text}`).toBe(true);
    }
  });
  it("no sliders but Resolution: his GIFs have no controls", () => {
    for (const d of defs)
      expect(
        (d.params ?? []).filter((q) => q.id !== "detail"),
        d.id,
      ).toEqual([]);
  });
});

const slow = (d: PlotDef) => !!d.slowSeconds && !process.env.TM_SLOW;

describe("g3 defs return finite numbers", () => {
  for (const d of defs)
    it(d.id, { timeout: 170_000 }, () => {
      if (!d.slowSeconds || process.env.TM_SLOW) {
        const t0 = performance.now();
        const spec = makeSpec(d, get);
        const first = performance.now() - t0;
        expect(spec.provenance).toBe("computed-from-austins-model");
        checkSeries(d.id, spec.series);
        if (d.animate) {
          const p = defaultParams(d);
          const t1 = performance.now();
          const frames = [1.7, 2.9, 5.3, 8.1].map((t) => d.series(get, p, t));
          const ms = (performance.now() - t1) / frames.length;
          for (const f of frames) checkSeries(d.id, f);
          console.log(`${d.id}: first ${first.toFixed(0)} ms, frame ${ms.toFixed(1)} ms`);
        } else console.log(`${d.id}: ${first.toFixed(0)} ms`);
      }
    });
});

describe("g3 plotted values are his", () => {
  it("laser-dish-assembly: 48 emitters, 48.1 m, 160.4 ns", () => {
    const s = draw("laser-dish-assembly");
    const d = dish();
    expect(xy(s, 0).x.length).toBe(48);
    d.emitters.forEach((e: { p: number[] }, i: number) => {
      expect([xy(s, 0).x[i], xy(s, 0).y[i], xy(s, 0).z?.[i]]).toEqual(e.p);
    });
    expect([xy(s, 1).x[0], xy(s, 1).y[0], xy(s, 1).z?.[0]]).toEqual(d.focus);
    expect(xy(s, 1).label).toContain("48.1 m from each to the focus");
    expect(d.at(d.focus).earliest * 1e9).toBeCloseTo(160.445, 2);
    expect(xy(s, 1).label).toContain("160.4 ns");
    // the rim passes through his rim emitters' radius about the focus, in the plane of the focus
    const rim = xy(s, 2);
    for (let i = 0; i < rim.x.length; i += 12) {
      expect(rim.x[i]).toBe(24);
      expect(Math.hypot(rim.y[i]!, rim.z![i]!)).toBeCloseTo(48.1, 2);
    }
  });

  it("laser-timing-fronts: fronts leave at his delays and meet at the focus at his arrival time", () => {
    const d = dish();
    const arrive = d.at(d.focus).earliest;
    const done = draw("laser-timing-fronts", {}, 0);
    // t = 0 is the GIF's opening frame: 0 ns, every front still on its emitter
    expect(xy(done, 2).label).toBe("wave fronts · 0 ns since launch");
    d.emitters.forEach((e: { p: number[] }, i: number) => {
      expect([xy(done, 2).x[i], xy(done, 2).y[i], xy(done, 2).z?.[i]]).toEqual(e.p);
    });
    for (const t of [0.8, 4, 6.4]) {
      const now = (t / 8) * arrive; // the 8 s loop runs from launch to arrival
      const s = draw("laser-timing-fronts", {}, t);
      const fr = xy(s, 2);
      expect(fr.label).toBe(`wave fronts · ${(now * 1e9).toFixed(0)} ns since launch`);
      d.emitters.forEach((e: { p: number[]; delay: number }, i: number) => {
        const f = (now - e.delay) / (arrive - e.delay);
        expect(fr.x[i]).toBeCloseTo(e.p[0]! + f * (24 - e.p[0]!), 9);
        expect(fr.z![i]).toBeCloseTo(e.p[2]! * (1 - f), 9);
        // his own arrival time at that point: the wave has reached it, no later than the clock
        const q = [fr.x[i]!, fr.y[i]!, fr.z![i]!];
        expect(d.at(q).earliest).toBeLessThanOrEqual(now + 1e-15);
        // early on, the nearest emitter is the front's own: his arrival time there is the clock
        if (t === 0.8) expect(d.at(q).earliest * 1e9).toBeCloseTo(now * 1e9, 6);
        // each front has travelled at his c since its own launch
        expect(Math.hypot(q[0]! - e.p[0]!, q[1]! - e.p[1]!, q[2]! - e.p[2]!)).toBeCloseTo(
          L().C * Math.max(0, now - e.delay),
          6,
        );
      });
    }
    expect(Math.max(...d.emitters.map((e: { delay: number }) => e.delay))).toBeLessThan(2e-12);
    expect(xy(done, 0).label).toBe("equal 48.1 m wave paths");
  });

  it("beam-pulse-slice: heatmap is his viewer's √min(1, at(p).sample(t, true) / compareScale)", () => {
    const d = dish();
    const cells = [
      [60, 51],
      [15, 8],
      [90, 75],
      [54, 51],
    ] as const;
    // the GIF's 50 frames, 4 to 430 ns in even steps; t = 0 is its opening frame
    expect(beamNs(0)).toBe(4);
    expect(beamNs(8.99)).toBe(430);
    // continuous between his frames: frame 12.5 at 2.25 s, and never outside 4..430
    expect(beamNs(2.25)).toBeCloseTo(4 + (12.5 * 426) / 49, 9);
    for (let i = 0; i < 900; i++) expect(beamNs(i / 100)).toBeLessThanOrEqual(430);
    const frames: [number, number][] = [
      [0, 4e-9],
      [2.25, beamNs(2.25) * 1e-9],
      [4.5, beamNs(4.5) * 1e-9],
      [4.1, beamNs(4.1) * 1e-9],
    ];
    for (const [t, now] of frames) {
      const hm = gridOf(draw("beam-pulse-slice", {}, t), 0);
      expect(hm.range).toEqual([0, 1]);
      expect(hm.label).toContain(`${(now * 1e9).toFixed(0)} ns`);
      for (const [i, j] of cells) {
        const p = [-36 + i, -51 + j, 0]; // 1 m apart on the 109 × 103 grid
        expect([hm.nx, hm.ny]).toEqual([109, 103]);
        expect(values(hm)[j * 109 + i]).toBeCloseTo(
          Math.sqrt(Math.min(1, d.at(p).sample(now, true) / d.compareScale)),
          6,
        );
      }
    }
    const s = draw("beam-pulse-slice");
    expect(xy(s, 1).x.length).toBe(96);
    expect(xy(s, 1).y[0]).toBe(Math.hypot(d.emitters[0].p[1], d.emitters[0].p[2]));
    expect(xy(s, 3).label).toContain("48.1 m to the focus");
    expect(gridOf(s, 0).label).toBe("pulse envelope · 4 ns · 50 MHz pulse · Four cycles per emitter");
    expect(d.pulseWidth).toBe(8e-8);
    expect(d.at(d.focus).sample(200.4e-9, true)).toBeCloseTo(0.0093555, 6);
    expect(d.at(d.focus).sample(117e-9, true)).toBe(0);
  });

  it("crystal-a-layers: 250 sites in 7 layers of 21, 37, 45, 44, 45, 37, 21", () => {
    const all = draw("crystal-a-layers", {}, 7);
    // t = 0 is the GIF's opening frame: one layer
    expect(xy(draw("crystal-a-layers"), 0).label).toBe(
      "1 of 7 grid layers · 2.818 m site spacing · 21 of 250 sites shown",
    );
    expect(xy(all, 0).x.length).toBe(250);
    const direct = g("temporalCrystal").build({
      pattern: "sc",
      spacing: 2.818,
      radius: 11,
      cavity: 0.5,
      unit: "point",
      center: [0, 0, 0],
    });
    expect(Array.from(xy(all, 0).x)).toEqual(direct.map((p: number[]) => p[0]));
    expect(Array.from(xy(all, 0).z ?? [])).toEqual(direct.map((p: number[]) => p[2]));
    const counts = [0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5].map(
      (t) => xy(draw("crystal-a-layers", {}, t), 0).x.length,
    );
    expect(counts).toEqual([21, 58, 103, 147, 192, 229, 250]);
    expect(xy(draw("crystal-a-layers", {}, 0.5), 0).label).toBe(
      "1 of 7 grid layers · 2.818 m site spacing · 21 of 250 sites shown",
    );
    expect(xy(all, 1).label).toBe("11 m model radius");
  });

  it("hyper-time-cube plots: 250 sites, 12 chambers × 6 spheres from chamberBeam.frame", () => {
    const study = g("clockRateSweepData");
    const frame = (lengthScale: number) =>
      g("chamberBeam").frame(
        L(),
        study,
        {
          lengthScale,
          mass: 1,
          stationary: true,
          pattern: "sync",
          radiusM: 7,
          channel: "extraLagPerHour",
          selected: study.readings[0],
        },
        0,
      ).chambers;
    type Chamber = { sources: { type: string; off: number[] }[] };
    const bodies = (scale: number): number[][] =>
      frame(scale).flatMap((c: Chamber) => c.sources.filter((q) => q.type === "body").map((q) => q.off));
    const full = draw("hyper-time-cube-chambers");
    expect(full.length).toBe(3); // frame, spheres, cores: what the GIF draws
    const body = bodies(1);
    expect(body.length).toBe(72);
    expect(Array.from(xy(full, 1).x)).toEqual(body.map((p) => p[0]));
    expect(Array.from(xy(full, 1).z ?? [])).toEqual(body.map((p) => p[2]));
    expect(xy(full, 2).x.length).toBe(12);
    expect(xy(full, 0).label).toBe("One Hyper Time Cube · One scatterer in the wave model");
    expect(xy(full, 1).label).toBe("Twelve Time Chambers · One on each corner");
    // every step of the frame polyline is an icosahedron edge of his 7 m cube
    const fx = xy(full, 0);
    for (let i = 1; i < fx.x.length; i++) {
      const dd = Math.hypot(fx.x[i]! - fx.x[i - 1]!, fx.y[i]! - fx.y[i - 1]!, fx.z![i]! - fx.z![i - 1]!);
      expect(dd).toBeGreaterThan(7);
      expect(dd).toBeLessThan(7.5);
    }
    const site = draw("hyper-time-cube-site");
    expect(xy(site, 0).x.length).toBe(250);
    expect(xy(site, 0).label).toBe("250 lattice sites · One cube per site");
    expect(Array.from(xy(site, 0).y)).toEqual(sitesA().map((p: number[]) => p[1]));
    const small = bodies(0.151);
    small.forEach((q, i) => {
      expect(xy(site, 3).x[i]).toBeCloseTo(q[0]! + 24 + 2.818, 12);
      expect(xy(site, 3).z![i]).toBeCloseTo(q[2]! + 2.818, 12);
    });
  });

  it("one-beam-crystal-wave: 178 cubes, 36 in the slice, map is Re[field e^{iωt}]", () => {
    const r = oneBeam(50e6);
    expect(r.sites.length).toBe(178);
    expect(r.core).toBeCloseTo(216.56, 1);
    const s0 = draw("one-beam-crystal-wave", {}, 0);
    const s1 = draw("one-beam-crystal-wave", {}, 0.56); // a quarter of the GIF's 2.24 s cycle
    const s2 = draw("one-beam-crystal-wave", {}, 1.12); // half of it
    expect(gridOf(s0, 0).kind).toBe("heatmap");
    expect(xy(s0, 1).x.length).toBe(36);
    expect(Array.from(xy(s0, 1).x)).toEqual(
      r.sites.filter((p: number[]) => Math.abs(p[2]!) < 1e-6).map((p: number[]) => p[0]),
    );
    const range = gridOf(s0, 0).range as [number, number];
    expect(range[0]).toBe(-range[1]);
    expect(gridOf(s1, 0).range).toEqual(range);
    for (const [i, j] of [
      [5, 7],
      [30, 20],
      [44, 33],
      [28, 24],
    ] as const) {
      const v = r.sol.field([10 + (28 * i) / 56, -12 + (24 * j) / 48, 0]);
      // the GIF-era 57 × 49 grid point (i, j) is (2i, 2j) of the 113 × 97 grid
      const k = 2 * j * 113 + 2 * i;
      expect(values(gridOf(s0, 0))[k]).toBeCloseTo(v[0], 5);
      expect(values(gridOf(s1, 0))[k]).toBeCloseTo(-v[1], 5);
      expect(values(gridOf(s2, 0))[k]).toBeCloseTo(-v[0], 5);
      expect(Math.hypot(v[0], v[1])).toBeLessThanOrEqual(range[1] * (1 + 1e-6));
    }
    // the phase runs continuously (the GIF shows 32 frames of it): a full cycle later the map repeats
    const s4 = values(gridOf(draw("one-beam-crystal-wave", {}, 2.24), 0));
    for (const k of [0, 500, 1400]) expect(s4[k]).toBeCloseTo(values(gridOf(s0, 0))[k] as number, 9);
    // the centre of the map is the hollow core itself
    const c = r.sol.field(CORE);
    expect(values(gridOf(s0, 0))[48 * 113 + 56]).toBeCloseTo(c[0], 5);
  });

  it("one-beam-crystal-tune: the GIF's four readouts, the peak, and the stepping marker", () => {
    const s = draw("one-beam-crystal-tune");
    const { x, y } = xy(s, 0);
    expect(x.length).toBe(41);
    expect(s.length).toBe(2);
    const at = (f: number) => y[Array.from(x).indexOf(f)] as number;
    expect(at(49)).toBeCloseTo(4.06, 2);
    expect(at(49.55)).toBeCloseTo(25.17, 2);
    expect(at(50.1)).toBeCloseTo(135.58, 2);
    expect(at(50.65)).toBeCloseTo(15.37, 2);
    expect(at(49.95)).toBeCloseTo(224.77, 2);
    expect(Math.max(...Array.from(y))).toBe(at(49.95));
    for (const f of [49, 50.1, 50.65]) expect(at(f)).toBe(oneBeam(f * 1e6).core);
    // the marker steps through the GIF's frames, one per 0.2 s
    expect(xy(s, 1).label).toBe("49.00 MHz · 4.1× bare beam at the core");
    expect(xy(draw("one-beam-crystal-tune", {}, 11 * 0.2 + 0.05), 1).label).toBe(
      "49.55 MHz · 25.2× bare beam at the core",
    );
    expect(xy(draw("one-beam-crystal-tune", {}, 22 * 0.2 + 0.05), 1).label).toBe(
      "50.10 MHz · 135.6× bare beam at the core",
    );
    const m = xy(draw("one-beam-crystal-tune", {}, 33 * 0.2 + 0.05), 1);
    expect(m.label).toBe("50.65 MHz · 15.4× bare beam at the core");
    expect(m.y[0]).toBe(at(50.65));
  });

  it("eight-lasers-layout: 250 sites and eight directions on the cube diagonals", () => {
    const run = sw.solve(crystalA);
    const s = draw("eight-lasers-layout");
    expect(xy(s, 0).x.length).toBe(250);
    expect(Array.from(xy(s, 0).x)).toEqual(run.sites.map((p: number[]) => p[0]));
    expect(xy(s, 1).x.length).toBe(8);
    expect(xy(s, 1).label).toBe("8 aiming directions");
    run.frames.forEach((f: { toWorld: (p: number[]) => number[] }, i: number) => {
      const p = f.toWorld([0, 0, 0]);
      expect([xy(s, 1).x[i], xy(s, 1).y[i], xy(s, 1).z?.[i]]).toEqual(p);
      expect(Math.abs(p[1]!)).toBeCloseTo(13.856, 3);
      // each aiming line runs from that laser to the one focus
      expect(xy(s, 2).x[2 * i]).toBe(p[0]);
      expect(xy(s, 2).x[2 * i + 1]).toBe(24);
    });
    expect(s.length).toBe(4);
  });

  it("one-chamber-wave and reflector-sheet-wave equal his solver's field", () => {
    const k = (L().TAU * 50e6) / L().C;
    const inc = (p: number[]) => [Math.cos(k * p[0]!), -Math.sin(k * p[0]!)];
    const at = (i: number, j: number) => [-21 + (42 * i) / 70, 1.5, -13 + (26 * j) / 44];
    const one = g("temporalCrystal").solve([[0, 0, 0]], k, -1.2, inc);
    const v = one.field([-3, 1.5, 0]);
    expect(v[0]).toBeCloseTo(-0.808, 3);
    expect(v[1]).toBeCloseTo(0.103, 3);
    const c0 = draw("one-chamber-wave");
    const c1 = draw("one-chamber-wave", {}, 0.4); // a quarter of his 1.6 s cycle
    expect(gridOf(c0, 0).range).toEqual([-1.6, 1.6]);
    const node = (i: number, j: number) => 2 * j * 141 + 2 * i; // GIF-era 71 × 45 point on 141 × 89
    expect(gridOf(c0, 0).nx).toBe(141);
    expect(values(gridOf(c0, 0))[node(30, 22)]).toBeCloseTo(v[0], 6); // x = −3, z = 0
    for (const [i, j] of [
      [4, 20],
      [40, 10],
      [66, 31],
    ] as const) {
      const w = one.field(at(i, j));
      expect(values(gridOf(c0, 0))[node(i, j)]).toBeCloseTo(w[0], 6);
      expect(values(gridOf(c1, 0))[node(i, j)]).toBeCloseTo(-w[1], 6);
    }

    // his toolkit scene with Layers 3: 13 × 13 chambers per layer, 3 m apart, tuning −1.2
    const sites: number[][] = [];
    for (let l = 0; l < 3; l++)
      for (let i = 0; i < 13; i++) for (let j = 0; j < 13; j++) sites.push([l * 3, (i - 6) * 3, (j - 6) * 3]);
    const sol = g("temporalCrystal").solve(sites, k, -1.2, inc);
    const s0 = draw("reflector-sheet-wave");
    const s1 = draw("reflector-sheet-wave", {}, 0.4);
    expect(gridOf(s0, 0).range).toEqual([-1.6, 1.6]);
    for (const [i, j] of [
      [4, 28],
      [40, 10],
      [52, 30],
      [20, 22],
    ] as const) {
      const w = sol.field(at(i, j));
      expect(values(gridOf(s0, 0))[node(i, j)]).toBeCloseTo(w[0], 6);
      expect(values(gridOf(s1, 0))[node(i, j)]).toBeCloseTo(-w[1], 6);
    }
    // three columns of the chambers inside his window (z from −12 to 12 m)
    expect(xy(s0, 1).x.length).toBe(9);
    expect([...new Set(xy(s0, 1).x)]).toEqual([0]);
    expect(xy(s0, 2).x.length).toBe(18);
    expect([...new Set(xy(s0, 2).x)]).toEqual([3, 6]);
    expect(xy(s0, 1).color).toBe("#dceaf7");
  });

  it("sculpt plots: 462 Mantle sites at 11.2-18.7 m, 4,488 reflector sites out to 40 m", () => {
    const DS = g("createDesignedStructures")();
    const shell = DS.sites("shell", CORE, sitesA());
    const refl = DS.sites("reflector", CORE, sitesA());
    // t = 0 is the GIF's opening frame: 0 added sites
    const m0 = draw("sculpt-mantle-sites");
    expect(m0.length).toBe(1);
    expect(xy(m0, 0).x.length).toBe(250);
    expect(xy(m0, 0).label).toBe(
      "Crystal A with the Mantle · 250-site core · 0 of 462 added sites · 11.2–18.7 m from center",
    );
    expect(xy(draw("sculpt-reflector-sites"), 0).label).toBe(
      "Crystal A with the Reflectors · 250-site core · 0 of 4,488 added sites · Out to 40 m from center",
    );
    const m = draw("sculpt-mantle-sites", {}, 8);
    expect(xy(m, 1).x.length).toBe(462);
    expect(Array.from(xy(m, 1).x)).toEqual(shell.sites.slice(250).map((p: number[]) => p[0]));
    expect(xy(m, 0).label).toBe(
      "Crystal A with the Mantle · 250-site core · 462 of 462 added sites · 11.2–18.7 m from center",
    );
    const r = draw("sculpt-reflector-sites", {}, 8);
    expect(xy(r, 1).x.length).toBe(4488);
    expect(xy(r, 0).label).toBe(
      "Crystal A with the Reflectors · 250-site core · 4,488 of 4,488 added sites · Out to 40 m from center",
    );
    for (const t of [1.2, 3, 5.4]) {
      const part = draw("sculpt-reflector-sites", {}, t);
      const n = xy(part, 1).x.length;
      expect(n).toBe(Math.round((t / 9 / 0.8) * 4488));
      expect(Array.from(xy(part, 1).y)).toEqual(refl.sites.slice(250, 250 + n).map((p: number[]) => p[1]));
      const mp = draw("sculpt-mantle-sites", {}, t);
      const k = xy(mp, 1).x.length;
      expect(k).toBe(Math.round((t / 9 / 0.8) * 462));
      expect(Array.from(xy(mp, 1).z ?? [])).toEqual(
        shell.sites.slice(250, 250 + k).map((p: number[]) => p[2]),
      );
      expect(xy(mp, 0).label).toBe(
        `Crystal A with the Mantle · 250-site core · ${k} of 462 added sites · 11.2–18.7 m from center`,
      );
    }
  });

  it("mantle maps: core ×1 / ×18 / ×0.42 on one scale; map equals run.energy / Crystal A's core energy", {
    timeout: 120_000,
  }, () => {
    const rA = sw.solve(crystalA);
    const rS = sw.solve({ ...crystalA, design: "shell" });
    expect(rA.core).toBeCloseTo(456.175, 2);
    expect(rS.core / rA.core).toBeCloseTo(18.28, 2);
    const coreA = rA.energy(CORE);
    expect(coreA / rA.u0).toBeCloseTo(rA.core, 6);
    const a = draw("mantle-energy-a");
    const s = draw("mantle-energy-shell");
    const o = draw("mantle-energy-out");
    expect(gridOf(a, 0).label).toBe("Temporal Crystal A alone · core wave intensity ×1");
    expect(gridOf(s, 0).label).toBe("+ Temporal Mantle · core wave intensity ×18");
    expect(gridOf(o, 0).label).toBe("Mantle moved out 37.5 cm · core wave intensity ×0.42");
    // one shared colour range: 0 to the Mantle case's core value
    for (const m of [a, s, o]) expect(gridOf(m, 0).range).toEqual([0, rS.core / rA.core]);
    expect(xy(a, 1).x.length).toBe(30);
    expect(xy(s, 1).x.length).toBe(30);
    expect(xy(s, 2).x.length).toBe(14);
    for (const [i, j] of [
      [3, 4],
      [13, 21],
      [25, 9],
    ] as const) {
      const h = -20 + (40 * i) / 28;
      const v = -20 + (40 * j) / 28;
      const p = [24 + h / Math.SQRT2, h / Math.SQRT2, v];
      const eA = rA.energy(p) / coreA;
      const eS = rS.energy(p) / coreA;
      expect(values(gridOf(a, 0))[j * 29 + i]! / eA).toBeCloseTo(1, 5);
      expect(values(gridOf(s, 0))[j * 29 + i]! / eS).toBeCloseTo(1, 5);
    }
    // the centre of each map is the core: the GIF's ×1, ×18 and ×0.42
    const mid = 14 * 29 + 14;
    expect(values(gridOf(a, 0))[mid]).toBeCloseTo(1, 5);
    expect(values(gridOf(s, 0))[mid]).toBeCloseTo(18.28, 2);
    expect(values(gridOf(o, 0))[mid]).toBeCloseTo(0.4223, 3);
    // the moved Mantle: his shell sites, each 0.375 m farther from the core
    const out = xy(o, 2);
    const base = xy(s, 2);
    expect(out.x.length).toBe(14);
    for (let i = 0; i < 14; i++)
      expect(Math.hypot(out.x[i]!, out.y[i]!) - Math.hypot(base.x[i]!, base.y[i]!)).toBeCloseTo(0.375, 6);
  });

  it("mantle-per-watt: ≈40× with the Mantle, 0.25× moved out", { timeout: 120_000 }, () => {
    if (slow(def("mantle-per-watt"))) return;
    const s = draw("mantle-per-watt");
    const perW = xy(s, 0).y;
    expect(perW[0]).toBe(1);
    expect(perW[1]).toBeCloseTo(39.42, 1);
    expect(perW[2]).toBeCloseTo(0.2476, 3);
    expect(xy(s, 0).label).toBe("1× / ≈40× / 0.25× clock drag per watt");
    expect(xy(s, 1).label).toBe("core wave intensity ×1 / ×18 / ×0.42");
    expect(xy(s, 1).y[0]).toBe(1);
    expect(xy(s, 1).y[1]).toBeCloseTo(18.28, 2);
    expect(xy(s, 1).y[2]).toBeCloseTo(0.4223, 3);
    expect(xy(s, 1).y[1]).toBe(sw.solve({ ...crystalA, design: "shell" }).core / sw.solve(crystalA).core);
    const a = sw.analyze(crystalA).lagPerW;
    expect(a).toBeCloseTo(9.508e-52, 54);
    expect(perW[1]).toBe(sw.analyze({ ...crystalA, design: "shell" }).lagPerW / a);
  });

  it("mantle-per-watt prints the GIF's rounding: 1× / ≈40× / 0.25×", () => {
    expect(perWattText([1, 39.42, 0.2476])).toBe("1× / ≈40× / 0.25×");
    expect(perWattText([1, 39.42 * 1.01, 0.2476 * 0.99])).toBe("1× / ≈40× / 0.25×");
    expect(perWattText([1, 18.28, 0.4223])).toBe("1× / ≈20× / 0.42×");
  });

  it("reflector-slice-sites: 4,738 cubes out to 40 m, 122 sites and 52 emitters in the slice", () => {
    const rR = sw.solve({ ...crystalA, design: "reflector", lasers: "mirror" });
    expect(rR.sites.length).toBe(4738);
    expect(rR.solver).toBe("symmetric");
    expect(rR.core).toBeCloseTo(3237.7, 0);
    const inSlice = (p: number[]) => Math.abs(p[0]! - 24 - p[1]!) < 1e-6;
    const s = draw("reflector-slice-sites");
    expect(xy(s, 0).x.length + xy(s, 1).x.length + xy(s, 2).x.length).toBe(122);
    expect(xy(s, 2).label).toBe("reflector cubes, out to 40 m");
    // every plotted site and emitter is one of his, at (√2·(x − 24), z)
    const sites: number[][] = rR.sites.filter(inSlice);
    const drawn = [0, 1, 2].flatMap((i) => Array.from(xy(s, i).x).map((x, n) => [x, xy(s, i).y[n]!]));
    const key = (h: number, v: number) => `${h.toFixed(6)}/${v.toFixed(6)}`;
    expect(new Set(drawn.map(([h, v]) => key(h!, v!)))).toEqual(
      new Set(sites.map((p) => key((p[0]! - 24) * Math.SQRT2, p[2]!))),
    );
    const em: number[][] = rR.emitters.map((e: { p: number[] }) => e.p).filter(inSlice);
    expect(xy(s, 3).x.length).toBe(52);
    expect(Array.from(xy(s, 3).y)).toEqual(em.map((p) => p[2]));
    expect(Array.from(xy(s, 3).x)).toEqual(em.map((p) => (p[0]! - 24) * Math.SQRT2));
    // four beam lines, each from the core to one of his laser centres 24 m out
    const lasers: number[][] = rR.frames
      .map((f: { toWorld: (p: number[]) => number[] }) => f.toWorld([0, 0, 0]))
      .filter(inSlice);
    expect(lasers.length).toBe(4);
    lasers.forEach((p, i) => {
      expect([xy(s, 4).x[2 * i], xy(s, 4).y[2 * i]]).toEqual([0, 0]);
      expect(xy(s, 4).x[2 * i + 1]).toBe((p[0]! - 24) * Math.SQRT2);
      expect(xy(s, 4).y[2 * i + 1]).toBe(p[2]);
      expect(Math.hypot(xy(s, 4).x[2 * i + 1]!, xy(s, 4).y[2 * i + 1]!)).toBeCloseTo(24, 9);
    });
  });

  it.skipIf(!process.env.TM_SLOW)(
    "reflector-return-fraction: two truePower outputs, ratio 0.04% / 99.96%",
    { timeout: 120_000 },
    () => {
      const s = draw("reflector-return-fraction");
      const [bare, kept] = xy(s, 0).y as number[];
      expect(bare).toBe(sw.truePower(sw.solve({ ...crystalA, lasers: "mirror", cavity: 12 })));
      expect(kept).toBe(sw.truePower(sw.solve({ ...crystalA, design: "reflector", lasers: "mirror" })));
      expect(1 - kept! / bare!).toBeCloseTo(0.99958, 4);
      expect(xy(s, 0).label).toContain(
        "Waves trying to leave 100% · Sent back by reflectors 99.96% · Topped up by lasers 0.04%",
      );
      expect(xy(s, 0).label).toContain("ratio inferred from his wording, not a function of his");
    },
  );

  it("reflector-per-watt: about 12,500× Crystal A (one run of his two analyses)", {
    timeout: 170_000,
  }, () => {
    if (slow(def("reflector-per-watt"))) return;
    const s = draw("reflector-per-watt");
    const [a, r] = xy(s, 0).y as number[];
    expect(a).toBeCloseTo(9.806e-52, 54);
    expect(r! / a!).toBeGreaterThan(12_400);
    expect(r! / a!).toBeLessThan(12_700);
  });

  it("the three slow defs are the only ones the default suite skips", () => {
    expect(defs.filter((d) => d.slowSeconds).map((d) => d.id)).toEqual([
      "mantle-per-watt",
      "reflector-return-fraction",
      "reflector-per-watt",
    ]);
  });

  it("calm-room-rule: the GIF's four rates, and one rate across the room", () => {
    const ch = g("calmChamber").create("calm-all");
    expect(ch.rateAt(0, 0)).toBeCloseTo(0.5517, 4);
    expect(ch.rateAt(0, 0.18627)).toBeCloseTo(0.3536, 4);
    expect(ch.rateAt(0, 0.57727)).toBeCloseTo(0.0987, 4);
    expect(ch.rateAt(0, 0.92098)).toBeCloseTo(0.0158, 4);
    // t = 0 is the GIF's opening frame: empty, 0.5517 s/s; the end of the loop is full, 0.0086 s/s
    expect(xy(draw("calm-room-rule"), 1).label).toBe("every clock in the room runs at 0.5517 s/s");
    expect(xy(draw("calm-room-rule"), 0).label).toContain("energy around the room 0%");
    expect(xy(draw("calm-room-rule", {}, 9.99), 1).label).toBe("every clock in the room runs at 0.0086 s/s");
    const radii: number[] = g("calmChamberData").radii;
    for (const t of [0.001, 1.3, 2.5, 4.1, 7.5]) {
      const fill = ch.fillAt((t / 10) * ch.period); // the 10 s loop is his period
      const s = draw("calm-room-rule", {}, t);
      expect(Array.from(xy(s, 0).y)).toEqual(radii.map((r) => ch.rateAt(r, fill)));
      const room = xy(s, 1).y;
      expect(room[0]).toBe(ch.rateAt(0.5, fill));
      expect(room[1]).toBe(ch.rateAt(2.5, fill));
      expect(room[2]).toBe(ch.rateAt(4.9, fill));
      expect(room[1]).toBeCloseTo(room[0]!, 12);
      expect(room[2]).toBeCloseTo(room[0]!, 12);
      expect(xy(s, 1).label).toBe(`every clock in the room runs at ${ch.rateAt(0, fill).toFixed(4)} s/s`);
    }
    expect(xy(draw("calm-room-rule", {}, 1e-6), 1).label).toBe("every clock in the room runs at 0.5517 s/s");
  });
});
