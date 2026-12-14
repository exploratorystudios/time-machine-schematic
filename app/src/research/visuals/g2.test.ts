// g2 visuals against his unmodified scripts in a node vm: every plotted number equals a direct call of
// his functions (or a read of his data) at the same input, and the numbers his GIFs print come out.
import { describe, expect, it } from "vitest";
import type { Series } from "@/plot/contract";
import { nodeLab } from "../lab-node";
import { defaultParams, makeSpec } from "../plots";
import { defs, lagPerWatt, visuals } from "./g2";

const get = nodeLab([...new Set(defs.flatMap((d) => d.extraScripts ?? []))]);
// biome-ignore lint/suspicious/noExplicitAny: his globals are untyped
type A = any;
const g = (n: string) => get<A>(n);
const def = (id: string) => {
  const d = defs.find((x) => x.id === id);
  if (!d) throw new Error(id);
  return d;
};
const at = (id: string, params: Record<string, number> = {}, t = 0) => {
  const d = def(id);
  return d.series(get, { ...defaultParams(d), ...params }, t);
};
type XY = Extract<Series, { kind: "line" | "points" }>;
const xy = (s: Series | undefined) => {
  if (!s || (s.kind !== "line" && s.kind !== "points")) throw new Error("not a line/points series");
  return s as XY;
};

function check(series: Series[]) {
  expect(series.length).toBeGreaterThan(0);
  for (const s of series) {
    if (s.kind === "line" || s.kind === "points") {
      expect(s.x.length).toBeGreaterThan(0);
      expect(s.y.length).toBe(s.x.length);
      if (s.z) expect(s.z.length).toBe(s.x.length);
      for (const v of [...s.x, ...s.y, ...(s.z ?? [])]) expect(Number.isFinite(v)).toBe(true);
    } else if (s.kind === "heatmap" || s.kind === "surface") {
      const v = s.kind === "heatmap" ? s.v : s.z;
      expect(v.length).toBe(s.nx * s.ny);
      expect(v.filter(Number.isFinite).length).toBeGreaterThanOrEqual(0.9 * v.length);
    } else if (s.kind === "vectors") {
      expect(s.dirs.length).toBe(s.origins.length);
      for (const v of [...s.origins, ...s.dirs]) expect(Number.isFinite(v)).toBe(true);
    } else if (s.kind === "hline") expect(Number.isFinite(s.y)).toBe(true);
  }
}

const light = defs.filter((d) => !d.heavy);
const OL = "research-archive/temporal-field-tests/orbital-levels/time_machine.html";
/** His page driven directly: choose a level and a probe clock, let him draw, read his own text. */
const olRead = (level: number, probe?: string) =>
  JSON.parse(
    get<(expr: string) => string>(`page:${OL}`)(`JSON.stringify((()=>{
      const lv=$('level'),sel=$('clockProbe'),prev=lv.value;
      lv.value=${JSON.stringify(String(level))};orbitalLevels.switchLevel(${level});orbitalLevels.draw(${level});
      const first=sel.value;
      if(${JSON.stringify(probe ?? "")}){sel.value=${JSON.stringify(probe ?? "")};orbitalLevels.draw(${level});}
      const out={facts:[...$('orbitHierarchyFacts').children].map(c=>c.textContent),
        rate:$('clockRate').textContent,ratio:$('clockRatio').textContent,year:$('clockYear').textContent,
        label:sel.selectedOptions[0].text};
      sel.value=first;orbitalLevels.draw(${level});lv.value=prev;lv.onchange();
      return out;})())`),
  ) as { facts: string[]; rate: string; ratio: string; year: string; label: string };
describe("g2 visuals", () => {
  it("lists every GIF once, points at real defs and records the comparison", () => {
    expect(visuals.length).toBe(13);
    expect(new Set(visuals.map((v) => v.id)).size).toBe(13);
    expect(new Set(defs.map((d) => d.id)).size).toBe(defs.length);
    const ids = new Set([...defs.map((d) => d.id), "lattice-release"]);
    const used = new Set(visuals.flatMap((v) => v.plots));
    for (const d of defs) expect(used.has(d.id), `${d.id} belongs to no visual`).toBe(true);
    for (const v of visuals) {
      for (const p of v.plots) expect(ids.has(p), `${v.id}: ${p}`).toBe(true);
      expect(v.shows.length, v.id).toBeGreaterThan(40);
      if (v.status === "live") {
        expect(v.plots.length).toBeGreaterThan(0);
        expect(v.live, v.id).toBeTruthy();
        expect(v.differences?.length, v.id).toBeGreaterThan(0);
        for (const d of v.differences ?? []) {
          expect(["cosmetic", "missing-feature", "value"]).toContain(d.severity);
          // a value difference is only left when its cause is in his own material
          if (d.severity === "value") expect(d.text, v.id).toMatch(/^His material: /);
        }
      } else {
        expect(v.plots.length, v.id).toBe(0);
        expect(v.reason).toBeTruthy();
      }
    }
  });

  it("GIF plots have no controls except his own function arguments at the GIF's value", () => {
    const withParams = Object.fromEntries(
      defs.filter((d) => d.params?.length).map((d) => [d.id, d.params?.map((q) => [q.id, q.value])]),
    );
    expect(withParams).toEqual({
      "level-7-formation": [["detail", 1]],
      "level-7-ring-one": [["detail", 1]],
      "nested-zoom-formation": [["detail", 1]],
      "swing-cancels": [["detail", 1]],
      "hyper-time-cube-geometry": [["radiusM", 7]],
      "hyper-time-cube-emitter": [["cornerStroke", 0.25]],
      "one-emitter-pulse-cut": [
        ["frequency", 50e6],
        ["detail", 1],
      ],
      "one-emitter-source-trace": [
        ["frequency", 50e6],
        ["detail", 1],
      ],
    });
    // his pulse-frequency select (time_machine.html:112): 25, 50 and 100 MHz, 50 selected
    for (const id of ["one-emitter-pulse-cut", "one-emitter-source-trace"])
      expect(def(id).params?.[0]?.options).toEqual([
        { value: 25e6, label: "25 MHz" },
        { value: 50e6, label: "50 MHz" },
        { value: 100e6, label: "100 MHz" },
      ]);
  });

  for (const d of light)
    it(`${d.id} builds finite series`, () => {
      const spec = makeSpec(d, get);
      expect(spec.provenance).toBe("computed-from-austins-model");
      check(spec.series);
      if (d.animate) {
        check(d.series(get, defaultParams(d), 1.7));
        const t0 = performance.now();
        for (let i = 0; i < 20; i++) d.series(get, defaultParams(d), 0.31 * i);
        console.log(`${d.id}: ${((performance.now() - t0) / 20).toFixed(2)} ms/frame`);
      }
    });

  it("lattice-release-scene reads his frames", () => {
    const T = g("latticeTest");
    const f0 = at("lattice-release-scene");
    expect(xy(f0[1]).x).toEqual(T.sites.map((s: A) => s[0] * T.frames[0].spacingAU));
    expect(f0[1]?.label).toContain("Spacing between rings 1.000 AU · Since release 0.00 years");
    expect(f0[2]?.label).toBe(
      "Clock at the empty center 234 ns/h · Compactness (1 = black hole) 1.3e-10 · Too small to show on the bar.",
    );
    expect(f0[0]?.label).toBe(
      "Holding the shape would take 1.45×10²² N on every ring. Magnets supply 6.4×10⁻¹⁷ of it.",
    );
    // the GIF's frames n (0.06 s each) and what it prints on them
    for (const [n, i, text, lag] of [
      [20, 55, "0.949 AU · Since release 1.06 years", "246 ns/h · Compactness (1 = black hole) 1.4e-10"],
      [40, 110, "0.783 AU · Since release 2.13 years", "298 ns/h · Compactness (1 = black hole) 1.7e-10"],
      [55, 151, "0.552 AU · Since release 2.92 years", "423 ns/h · Compactness (1 = black hole) 2.3e-10"],
      [65, 178, "0.297 AU · Since release 3.44 years", "785 ns/h · Compactness (1 = black hole) 4.3e-10"],
      [79, 192, "0.041 AU · Since release 3.71 years", "5,701 ns/h · Compactness (1 = black hole) 3.0e-9"],
    ] as const) {
      const fi = at("lattice-release-scene", {}, 0.06 * n);
      expect(xy(fi[1]).x).toEqual(T.sites.map((s: A) => s[0] * T.frames[i].spacingAU));
      expect(xy(fi[1]).z).toEqual(T.sites.map((s: A) => s[2] * T.frames[i].spacingAU));
      expect(fi[1]?.label).toContain(text);
      expect(fi[2]?.label).toContain(lag);
    }
    // the last ten GIF frames hold his final frame, then it loops
    expect(at("lattice-release-scene", {}, 4.2)[1]?.label).toContain("0.041 AU");
    expect(at("lattice-release-scene", {}, 4.8 + 0.01)[1]?.label).toContain("1.000 AU");
    // the wire only walks along his 24 edges
    const w = xy(f0[0]);
    const key = (x: number, y: number, z: number) => [x, y, z].map((v) => v.toFixed(6)).join(",");
    const idx = new Map(T.sites.map((s: A, n: number) => [key(s[0], s[1], s[2]), n]));
    const edges = new Set(T.edges.flatMap(([a, b]: A) => [`${a}-${b}`, `${b}-${a}`]));
    const seen = new Set<string>();
    for (let n = 1; n < w.x.length; n++) {
      const a = idx.get(key(w.x[n - 1] ?? 0, w.y[n - 1] ?? 0, w.z?.[n - 1] ?? 0));
      const b = idx.get(key(w.x[n] ?? 0, w.y[n] ?? 0, w.z?.[n] ?? 0));
      expect(edges.has(`${a}-${b}`)).toBe(true);
      seen.add(`${a}-${b}`).add(`${b}-${a}`);
    }
    expect(seen.size).toBe(48);
  });

  it("lattice-pull-held-still is −shapeCoefficient × site, drawn at 0.1 AU per G·M/AU²", () => {
    const T = g("latticeTest");
    const s = at("lattice-pull-held-still");
    const v = s[2];
    if (v?.kind !== "vectors") throw new Error("no vectors");
    expect(T.shapeCoefficient).toBeCloseTo(4.111807319565799, 12);
    expect(v.origins.length).toBe(36);
    T.sites.flat().forEach((c: number, i: number) => {
      expect(v.origins[i]).toBeCloseTo(c, 6);
      expect(v.dirs[i]).toBeCloseTo(-0.1 * T.shapeCoefficient * c, 6);
    });
    expect(xy(s[1]).x).toEqual(T.sites.map((p: A) => p[0]));
    expect(s[0]?.label).toBe("Released, it shrinks from 1 AU to 0.041 AU in 3.71 years");
    expect(v.label).toBe(
      "Arrows show the pull left over on each ring, from the gravity of the other eleven.",
    );
  });

  it("level-7-formation: his page's 3.01 years, 1 AU, 1,000 rings; positions are fieldLab.snapshot", () => {
    const F = g("fieldLab");
    const AU = g("levelEight").AU;
    const n7 = F.configuration(7, 0);
    // one trip around the centre per 4.8 s GIF loop
    for (const t of [0, 1.1, 2.9, 4.7, 4.8 + 1.1]) {
      const s = at("level-7-formation", {}, t);
      const b = F.snapshot(n7, ((t / 4.8) % 1) * n7.count).bodies;
      expect(xy(s[1]).x[0]).toBe(b[0].p[0] / AU);
      expect(xy(s[3]).x[0]).toBe(b[1].p[0] / AU);
      expect(xy(s[3]).y[0]).toBe(b[1].p[1] / AU);
      expect(xy(s[2]).x).toEqual(b.slice(2).map((q: A) => q.p[0] / AU));
      expect(xy(s[2]).x.length).toBe(11);
    }
    const page = olRead(7);
    expect(page.facts).toEqual([
      "Orbital period3.01 years",
      "Neighbor spacing1 AU",
      "Central mass / ring mass1000×",
      "Central mass compactness6.69e-6",
      "Enclosing compactness8.19e-9",
      "Exterior clock lag per hour19.913 µs/h",
    ]);
    const s = at("level-7-formation");
    expect(s[0]?.label).toBe("Ring around the center 3.01 years");
    expect(s[1]?.label).toBe("Central mass: 1,000 rings, about 0.79 Suns");
    expect(s[2]?.label).toBe("Twelve rings, 1 AU apart");
    expect(s[3]?.label).toBe("Ring 1 · ≈932 inner orbits per trip around the center");
    // the 0.79 Suns: 207,000 planets of his benchmark planet mass
    expect(n7.primaryMass / F.configuration(6, 0).m).toBeCloseTo(207000, 6);
    expect((207000 * g("ringExperiment").latticeMassKg) / g("levelEight").SUN).toBeCloseTo(0.79274, 4);
    // the rings sit on his 1.93 AU orbit, 1 AU from their neighbours
    const r = xy(s[2]);
    expect(Math.hypot(r.x[0] ?? 0, r.y[0] ?? 0, r.z?.[0] ?? 0)).toBeCloseTo(1.93185, 4);
    expect(
      Math.hypot(
        (r.x[1] ?? 0) - (r.x[0] ?? 0),
        (r.y[1] ?? 0) - (r.y[0] ?? 0),
        (r.z?.[1] ?? 0) - (r.z?.[0] ?? 0),
      ),
    ).toBeCloseTo(1, 6);
  });

  it("level-7-ring-one: his page's 28.3 hours; positions are fieldLab.snapshot", () => {
    const F = g("fieldLab");
    const n6 = F.configuration(6, 0);
    for (const t of [0, 1.3, 2.9, 3.7]) {
      const s = at("level-7-ring-one", {}, t);
      const b = F.snapshot(n6, (t / 4) * 7).bodies;
      expect(xy(s[1]).x[0]).toBe(b[0].p[0] / 1e6);
      expect(xy(s[2]).x).toEqual(b.slice(1).map((q: A) => q.p[0] / 1e6));
      expect(xy(s[2]).y).toEqual(b.slice(1).map((q: A) => q.p[1] / 1e6));
      expect(xy(s[2]).x.length).toBe(7);
    }
    expect(olRead(6).facts[0]).toBe("Orbital period28.3 hours");
    const s = at("level-7-ring-one");
    expect(s[0]?.label).toBe("Planets around their ring 28.3 hours");
    const p = xy(s[2]);
    expect(Math.hypot(p.x[0] ?? 0, p.y[0] ?? 0, p.z?.[0] ?? 0)).toBeCloseTo(300, 6); // 300,000 km orbit
  });

  it("level-7-clocks: his page's printed rate; the GIF's days and every readout it prints", () => {
    const F = g("fieldLab");
    const YEAR = g("levelEight").YEAR;
    expect(YEAR / F.DAY).toBe(365.25);
    const his = olRead(7, "core7");
    expect(his.rate).toBe("12.04 ms per distant hour");
    expect(his.ratio).toBe("1 − 3.345×10⁻⁶");
    const rate = 3.345e-6;
    // the GIF's frames k (0.125 s each): day round(365.25 k / 69), then one distant year
    const frame = (k: number) => at("level-7-clocks", {}, 0.125 * k);
    const s0 = frame(0);
    const l = xy(s0[0]);
    expect(l.x).toEqual([0, 365.25]);
    for (const [k, x] of [
      [0, 0],
      [1, 365.25],
    ] as const)
      expect(l.y[k]).toBe(rate * x * F.DAY);
    expect(s0[0]?.label).toBe(
      "Clock on the central mass (207,000 planets' worth of mass below it): it loses 12.0 milliseconds per distant hour, or 1.76 minutes per distant year",
    );
    for (const [k, day, label] of [
      [0, 0, "Clock on the central mass 12:00:00.00 · 0.0 s behind"],
      [1, 5, "Clock on the central mass 11:59:58.55 · 1.4 s behind"],
      [26, 138, "Clock on the central mass 11:59:20.12 · 39.9 s behind"],
      [2, 11, "Clock on the central mass 11:59:56.82 · 3.2 s behind"],
      [3, 16, "Clock on the central mass 11:59:55.38 · 4.6 s behind"],
      [25, 132, "Clock on the central mass 11:59:21.85 · 38.1 s behind"],
      [27, 143, "Clock on the central mass 11:59:18.67 · 41.3 s behind"],
      [50, 265, "Clock on the central mass 11:58:43.41 · 76.6 s behind"],
      [51, 270, "Clock on the central mass 11:58:41.97 · 78.0 s behind"],
      [52, 275, "Clock on the central mass 11:58:40.52 · 79.5 s behind"],
      [53, 281, "Clock on the central mass 11:58:38.79 · 81.2 s behind"],
      [54, 286, "Clock on the central mass 11:58:37.34 · 82.7 s behind"],
      [68, 360, "Clock on the central mass 11:58:15.96 · 104.0 s behind"],
      [69, 365, "Clock on the central mass 11:58:14.51 · 105.5 s behind"],
    ] as const) {
      const s = frame(k);
      const h = s[1];
      if (h?.kind !== "hline") throw new Error("no distant observer");
      expect(h.y).toBe(0);
      expect(h.label).toBe(
        `Distant observer · At rest, far outside the formation · 12:00:00 · day ${day} on this clock`,
      );
      expect(xy(s[2]).x).toEqual([day]);
      expect(xy(s[2]).y[0]).toBe(rate * day * F.DAY);
      expect(s[2]?.label).toBe(label);
    }
    const year = frame(80);
    expect(year[1]?.label).toBe(
      "Distant observer · At rest, far outside the formation · 12:00:00 · one distant year",
    );
    // like the GIF, the year frames keep the day-365 readings
    expect(xy(year[2]).x).toEqual([365]);
    expect(year[2]?.label).toBe(
      "After one distant year · Clock on the central mass 11:58:14.51 · 1 min 45.5 s behind",
    );
    expect(year[0]?.label).toBe(
      "Clock on the central mass (207,000 planets' worth of mass below it). Ten years there would leave you about 17.6 minutes younger than everyone far away.",
    );
    expect(at("level-7-clocks", {}, 13.02)[2]?.label).toContain("0.0 s behind"); // loops after 13.01 s
    // between the GIF's frames it steps one distant noon at a time
    expect(xy(at("level-7-clocks", {}, 0.125 * 1.5)[2]).x).toEqual([8]);
  });

  it("black-hole-check uses his horizon formula and his model radius", () => {
    const E = g("levelEight");
    const F = g("fieldLab");
    const mass =
      (F.configuration(7, 0).primaryMass / F.configuration(6, 0).m) * g("ringExperiment").latticeMassKg;
    const rs = E.setup({ mass: mass / E.SUN, spin: 0 }).horizon / 1000;
    for (const [t, first] of [
      [0, true],
      [1.7, true],
      [1.8, false],
      [4.6, false],
      [4.7, true],
    ] as const) {
      const s = at("black-hole-check", {}, t);
      expect(xy(s[1]).x).toEqual([rs, rs]);
      expect(xy(s[2]).x).toEqual([rs]);
      expect(xy(s[3]).x).toEqual([350000, 350000]);
      expect(xy(s[4]).x).toEqual([350000]);
      expect(xy(s[0]).x).toEqual([rs, 350000]);
      // the GIF's two frames: the Schwarzschild marker highlighted for 1.74 s, then the model radius
      expect((xy(s[2]) as { size?: number }).size).toBe(first ? 9 : 5);
      expect((xy(s[4]) as { size?: number }).size).toBe(first ? 5 : 9);
    }
    const s = at("black-hole-check");
    expect(rs).toBeCloseTo(2.3412, 3);
    expect(F.configuration(7, 0).primaryRadius / 1000).toBe(350000);
    expect(350000 / rs).toBeCloseTo(149494, -1);
    // his page prints the same compactness: 6.69e-6 = 2.34 km / 350,000 km
    expect((rs / 350000).toExponential(2)).toBe("6.69e-6");
    expect(olRead(7, "core7").facts[3]).toBe("Central mass compactness6.69e-6");
    expect(s[0]?.label).toBe(
      "The modeled radius is about 150,000 times larger. Same mass in both comparisons: about 0.79 Suns. A radius comparison in the spherical model. The central body stays at its modeled size.",
    );
    expect(s[1]?.label).toBe("Schwarzschild radius 2.34 km");
    expect(s[3]?.label).toBe("Radius in the model 350,000 km");
  });

  it("nested-zoom plots read fieldLab.snapshot, latticeInspection.scene and chamberLocal", () => {
    const I = g("latticeInspection");
    const F = g("fieldLab");
    const AU = g("levelEight").AU;
    const n7 = F.configuration(7, 0);
    const f = at("nested-zoom-formation");
    const b = F.snapshot(n7, 0).bodies;
    const rings = b.filter((q: A) => q.type === "ring");
    expect(xy(f[2]).x).toEqual(rings.map((q: A) => q.p[0] / AU));
    expect(xy(f[2]).y).toEqual(rings.map((q: A) => q.p[1] / AU));
    expect(xy(f[2]).z).toEqual(rings.map((q: A) => q.p[2] / AU));
    expect(xy(f[2]).x.length).toBe(12);
    expect(xy(f[1]).x).toEqual([b[0].p[0] / AU]);
    // the same orbit as the explainer's Level 7: radius 1 AU / (2 sin 15°), the page's 1 AU spacing
    const o = xy(f[0]);
    for (const k of [0, 30, 61, 96])
      expect(Math.hypot(o.x[k] ?? 0, o.y[k] ?? 0, o.z?.[k] ?? 0)).toBeCloseTo(
        1 / (2 * Math.sin(Math.PI / 12)),
        6,
      );
    for (const t of [0, 1.3, 3.8]) {
      const core = F.chamberLocal(t, 5, "traveling").find((q: A) => q.type === "core");
      const m = xy(at("nested-zoom-magnet", {}, t)[0]);
      expect(m.x).toEqual([-core.n[0], core.n[0]]);
      expect(m.z).toEqual([-core.n[2], core.n[2]]);
    }
    const ring = at("nested-zoom-ring");
    const R = I.scene(["0"]);
    expect(xy(ring[2]).x).toEqual(R.bodies.slice(1).map((b: A) => b.p[0]));
    expect(xy(ring[2]).y).toEqual(R.bodies.slice(1).map((b: A) => b.p[1]));
    expect(xy(ring[2]).x.length).toBe(7);
    expect(xy(ring[1]).x).toEqual([R.bodies[0].p[0]]);
    expect(xy(ring[0]).y).toEqual(R.guides[0].path.map((p: number[]) => p[1]));
    const planet = at("nested-zoom-planet");
    const P = I.scene(["0", "0"]);
    expect(planet.length).toBe(2);
    expect(xy(planet[0]).x.length + xy(planet[1]).x.length).toBe(390);
    expect(xy(planet[0]).x.length).toBe(144);
    expect(planet[0]?.label).toContain("390 sampled sites in two layers");
    const inner = P.bodies.filter((b: A) => b.kind === "inner");
    const outer = P.bodies.filter((b: A) => b.kind === "outerBand");
    expect(xy(planet[0]).x).toEqual(inner.map((b: A) => b.p[0]));
    expect(xy(planet[0]).z).toEqual(inner.map((b: A) => b.p[2]));
    expect(xy(planet[1]).y).toEqual(outer.map((b: A) => b.p[1]));
    for (const t of [0, 1.7, 4.2]) {
      const ch = at("nested-zoom-chamber", {}, t);
      const parts = g("fieldLab").chamberLocal(t, 5, "traveling");
      const of = (type: string, k: number) =>
        parts.filter((q: { type: string }) => q.type === type).map((q: A) => q.p[k]);
      expect(ch.length).toBe(3);
      expect(xy(ch[0]).x).toEqual(of("body", 0));
      expect(xy(ch[0]).z).toEqual(of("body", 2));
      expect(xy(ch[1]).y).toEqual(of("core", 1));
      expect(xy(ch[2]).x).toEqual(of("magnet", 0));
      expect(xy(ch[0]).x.length).toBe(6);
      expect(xy(ch[1]).x.length + xy(ch[2]).x.length).toBe(4); // "four magnets"
    }
  });

  it("swing-cancels equals emittedPulse lag and steadyLag on every frame the GIF prints", () => {
    const m = g("emittedPulse").model(
      { geometry: "single", timing: "flat", frequency: 50e6, coupling: "square" },
      g("fieldLab").C,
    );
    // every frame of the GIF (duplicates merged): swing size, average clock rate, lost per hour
    const gif: [number, number, number][] = [
      [0.0, 1.0, 0],
      [0.0, 1.0, 0],
      [0.01, 1.0, 0],
      [0.01, 1.0, 0],
      [0.02, 0.9999, 0],
      [0.02, 0.9999, 0],
      [0.03, 0.9998, 1],
      [0.04, 0.9997, 1],
      [0.05, 0.9995, 2],
      [0.06, 0.9992, 3],
      [0.07, 0.9989, 4],
      [0.08, 0.9985, 6],
      [0.09, 0.998, 7],
      [0.1, 0.9973, 10],
      [0.12, 0.9966, 12],
      [0.13, 0.9957, 15],
      [0.14, 0.9947, 19],
      [0.16, 0.9936, 23],
      [0.17, 0.9923, 28],
      [0.19, 0.9908, 33],
      [0.2, 0.9892, 39],
      [0.22, 0.9874, 45],
      [0.23, 0.9855, 52],
      [0.25, 0.9833, 60],
      [0.27, 0.981, 68],
      [0.28, 0.9785, 77],
      [0.3, 0.9758, 87],
      [0.31, 0.973, 97],
      [0.33, 0.9699, 108],
      [0.34, 0.9667, 120],
      [0.36, 0.9633, 132],
      [0.37, 0.9597, 145],
      [0.38, 0.956, 158],
      [0.4, 0.9521, 172],
      [0.41, 0.9481, 187],
      [0.42, 0.944, 202],
      [0.43, 0.9397, 217],
      [0.44, 0.9354, 232],
      [0.45, 0.9311, 248],
      [0.46, 0.9267, 264],
      [0.47, 0.9224, 279],
      [0.48, 0.9181, 295],
      [0.48, 0.914, 310],
      [0.49, 0.9101, 324],
      [0.49, 0.9066, 336],
      [0.5, 0.9036, 347],
      [0.5, 0.9013, 355],
      ...Array.from({ length: 12 }, (): [number, number, number] => [0.5, 0.9003, 359]),
    ];
    expect(gif.length).toBe(59);
    gif.forEach(([A, rate, lost], i) => {
      // merged frame i is the GIF's frame f = i + 1 (its first two frames are identical)
      const s = at("swing-cancels", {}, i ? (i + 1) * 0.08 : 0);
      expect(s[0]?.label).toBe(`Swing size ±${A.toFixed(2)}`);
      expect(s[1]?.label).toBe(
        `average · Average clock rate ${rate.toFixed(4)} s/s · Lost per hour: ${lost} s`,
      );
    });
    // the curve and the average are his lag and steadyLag, slid f / 18 of a cycle
    for (const f of [0, 13, 30, 47, 52, 59]) {
      const u = Math.min(1, f / 48);
      const A = 0.5 * u * u * (3 - 2 * u);
      const s = at("swing-cancels", {}, f * 0.08);
      const c = xy(s[0]);
      expect(c.x.length).toBe(321);
      expect(c.x.at(-1)).toBe(4);
      for (const i of [0, 17, 160, 320])
        expect(c.y[i]).toBe(1 - m.lag(A * Math.cos(2 * Math.PI * ((c.x[i] ?? 0) - f / 18))));
      const h = s[1];
      if (h?.kind !== "hline") throw new Error("no hline");
      expect(h.y).toBe(1 - m.steadyLag(A));
    }
    // frame 59 holds for 1.6 s, then the run starts over
    expect(at("swing-cancels", {}, 6.3)).toEqual(at("swing-cancels", {}, 59 * 0.08 + 0.01));
    expect(at("swing-cancels", {}, 6.33)[0]?.label).toBe("Swing size ±0.00");
  });

  for (const [id, pattern] of [
    ["base-chamber-staggered", "traveling"],
    ["base-chamber-in-step", "sync"],
  ] as const)
    it(`${id} equals fieldLab.chamberLocal(t, 5, '${pattern}'); ±0.25 m at 1.75 m`, () => {
      const F = g("fieldLab");
      for (const t of [0, 0.8, 1.25, 2.5, 4.4]) {
        const s = at(id, {}, t);
        const parts = F.chamberLocal(t, 5, pattern);
        const of = (type: string, k: number) =>
          parts.filter((q: { type: string }) => q.type === type).map((q: A) => q.p[k]);
        expect(xy(s[1]).x).toEqual(of("body", 0));
        expect(xy(s[1]).y).toEqual(of("body", 1));
        expect(xy(s[1]).z).toEqual(of("body", 2));
        expect(xy(s[2]).x).toEqual(of("core", 0));
        expect(xy(s[3]).z).toEqual(of("magnet", 2));
        expect(xy(s[1]).x.length).toBe(6);
        expect(xy(s[3]).x.length).toBe(3);
        // spokes: centre, sphere, centre, sphere, ...
        expect(xy(s[0]).x.filter((_, i) => i % 2 === 1)).toEqual(of("body", 0));
        expect(s[1]?.label).toBe("Six spheres, ±0.25 m at 1.75 m");
      }
      // sphere distances from the centre at the start, a quarter and half of the cycle
      const radii = (t: number) => {
        const b = xy(at(id, {}, t)[1]);
        return [0, 2, 4].map((i) => +Math.hypot(b.x[i] ?? 0, b.y[i] ?? 0, b.z?.[i] ?? 0).toFixed(3));
      };
      if (pattern === "sync") {
        expect(radii(0)).toEqual([2, 2, 2]);
        expect(radii(1.25)).toEqual([1.75, 1.75, 1.75]);
        expect(radii(2.5)).toEqual([1.5, 1.5, 1.5]);
      } else {
        expect(radii(0)).toEqual([2, 1.625, 1.625]);
        expect(radii(1.25)).toEqual([1.75, 1.533, 1.967]);
      }
    });

  it("hyper-time-cube plots equal chamberBeam.frame: 7.00, 7.36, 18.6 m; slide ±0.25 m", () => {
    const S = g("clockRateSweepData");
    const sel = {
      lengthScale: 1,
      mass: S.massKg,
      control: true,
      channel: "extraLagPerHour",
      selected: S.readings.find((r: { frequencyHz: number }) => r.frequencyHz === 0.2),
      pattern: "sync",
      radiusM: 7,
    };
    const frame = (more: object, t: number) =>
      g("chamberBeam").frame(g("fieldLab"), S, { ...sel, ...more }, t);
    for (const radiusM of [7, 4.826, 9.2]) {
      const f = frame({ radiusM, stationary: true }, 0);
      const s = at("hyper-time-cube-geometry", { radiusM });
      expect(xy(s[1]).x).toEqual(f.chambers.map((c: A) => c.center[0]));
      expect(xy(s[1]).z).toEqual(f.chambers.map((c: A) => c.center[2]));
      expect(xy(s[1]).x.length).toBe(12);
      expect(xy(s[2]).x.length).toBe(72);
      expect(s.length).toBe(4); // edges, centres, spheres, core magnets: no outer magnets in the GIF's glyph
      expect((s[0] as { dashed?: boolean }).dashed).toBeUndefined();
      expect(xy(s[2]).z?.[0]).toBe(f.chambers[0].sources[0].off[2]);
      expect(xy(s[0]).x.length).toBe(61); // 30 icosahedron edges, each walked both ways
    }
    const s = at("hyper-time-cube-geometry");
    expect(s[0]?.label).toBe("7.36 m between neighboring centers");
    expect(s[1]?.label).toBe("7.00 m to each chamber center · About 18.6 m across");
    expect(at("hyper-time-cube-geometry", { radiusM: 4.826 })[1]?.label).toContain("4.83 m");

    // one GIF loop (4.8 s) is one 5 s cycle of his frame
    for (const [t, stroke, way] of [
      [0.48, 0.25 * Math.sin(2 * Math.PI * 0.1), "outward"],
      [1.2, 0.25, "outward"],
      [1.92, 0.25 * Math.sin(2 * Math.PI * 0.4), "inward"],
      [3.6, -0.25, "inward"],
      [4.8 + 0.48, 0.25 * Math.sin(2 * Math.PI * 0.1), "outward"],
    ] as const) {
      const e = at("hyper-time-cube-emitter", {}, t);
      const time = ((t / 4.8) % 1) * 5;
      const fe = frame({ cornerStroke: 0.25 }, time);
      expect(fe.chambers[0].stroke).toBeCloseTo(stroke, 12);
      const centres = e[14];
      const ghosts = e[13];
      if (Math.abs(stroke) < 0.249) expect(centres?.label).toBe(`All 12 sliding ${way}`);
      expect(ghosts?.label).toBe("Ghost outline marks the resting position.");
      expect(xy(centres).x).toEqual(fe.chambers.map((c: A) => c.center[0]));
      expect(xy(centres).y).toEqual(fe.chambers.map((c: A) => c.center[1]));
      expect(Math.hypot(xy(centres).x[0] ?? 0, xy(centres).y[0] ?? 0, xy(centres).z?.[0] ?? 0)).toBeCloseTo(
        7 + stroke,
        9,
      );
      expect(Math.hypot(xy(ghosts).x[0] ?? 0, xy(ghosts).y[0] ?? 0, xy(ghosts).z?.[0] ?? 0)).toBeCloseTo(
        7,
        9,
      );
      // guide line j runs ± cornerStroke along chamber j's direction
      for (const j of [0, 5, 11]) {
        const gl = xy(e[1 + j]);
        const d = fe.chambers[j].direction;
        expect(gl.x).toEqual([d[0] * 6.75, d[0] * 7.25]);
        expect(gl.z).toEqual([d[2] * 6.75, d[2] * 7.25]);
      }
      expect(xy(e[15]).x[0]).toBe(fe.chambers[0].sources[0].on[0]);
      expect(e.length).toBe(17); // no outer magnets
    }
    const half = at("hyper-time-cube-emitter", { cornerStroke: 0.1 }, 1.2);
    expect(xy(half[14]).x).toEqual(frame({ cornerStroke: 0.1 }, 1.25).chambers.map((c: A) => c.center[0]));
  });

  it("one-emitter plots equal emittedPulse at(p).sample(t) at the GIF's 46.5, 92.9, 139.4 and 180 ns", () => {
    const C = g("fieldLab").C;
    const model = (frequency: number) =>
      g("emittedPulse").model({ geometry: "single", timing: "flat", frequency, coupling: "square" }, C);
    const m = model(50e6);
    expect(m.pulseWidth * 1e9).toBeCloseTo(80, 9); // four cycles at 50 MHz
    const step = 110 / 80;
    // the GIF's frames f (0.07 s each) at 180 f / 62 ns: 0, 46.5, 92.9, 139.4 and 180 ns
    for (const [f, ns] of [
      [0, 0],
      [16, 46.5],
      [32, 92.9],
      [48, 139.4],
      [62, 180],
    ] as const) {
      const t = 0.07 * f;
      const T = ((180 * f) / 62) * 1e-9;
      const s = at("one-emitter-pulse-cut", {}, t);
      expect(s.length).toBe(2); // the cut and the emitter, nothing else
      const h = s[0];
      if (h?.kind !== "heatmap") throw new Error("no heatmap");
      expect(h.label).toBe(`ψ·r · ${ns.toFixed(1)} ns after firing`);
      expect([h.x, h.y]).toEqual([
        [-55, 55],
        [-55, 55],
      ]);
      for (const [i, j] of [
        [44, 40],
        [47, 43],
        [40, 49],
        [62, 40],
        [3, 77],
        [70, 12],
      ] as const) {
        const x = -55 + step * i;
        const y = -55 + step * j;
        expect(h.v[2 * j * 161 + 2 * i]).toBeCloseTo((m.at([x, y, 0])?.sample(T) ?? 0) * Math.hypot(x, y), 5);
      }
      expect(xy(s[1]).x).toEqual([m.emitters[0].p[0]]);
      // the trace is drawn up to this time only
      const tr = xy(at("one-emitter-source-trace", {}, t)[0]);
      const a = m.at([0.5, 0, 0]);
      const end = Math.min((180 * f) / 62, m.pulseWidth * 1e9);
      expect(tr.x.at(-1)).toBeCloseTo(end, 9);
      expect(Math.max(...tr.x)).toBeCloseTo(end, 9);
      expect(tr.x.length).toBeGreaterThanOrEqual(2);
      tr.x.forEach((v, i) => {
        expect(tr.y[i]).toBe(a.sample(v * 1e-9 + 0.5 / C));
      });
      expect(at("one-emitter-source-trace", {}, t)[0]?.label).toBe(`${ns.toFixed(1)} ns after firing`);
    }
    // at 46.5 ns the pulse has reached 13.9 m and not 28 m; by 139.4 ns the centre is silent again
    const cut = (f: number) =>
      at("one-emitter-pulse-cut", {}, 0.07 * f)[0] as Extract<Series, { kind: "heatmap" }>;
    expect(cut(16).v[80 * 161 + 88]).not.toBe(0); // 5.5 m out at 46.5 ns
    expect(cut(16).v[80 * 161 + 124]).toBe(0); // 30 m out
    expect(cut(48).v[80 * 161 + 88]).toBe(0);
    expect(cut(48).v[80 * 161 + 124]).not.toBe(0);
    // continuous between the GIF's frames: halfway through frame 16 is 180 × 16.5 / 62 ns, his sample there
    const mid = at("one-emitter-pulse-cut", {}, 0.07 * 16.5)[0] as Extract<Series, { kind: "heatmap" }>;
    const Tm = ((180 * 16.5) / 62) * 1e-9;
    expect(mid.label).toBe(`ψ·r · ${(Tm * 1e9).toFixed(1)} ns after firing`);
    for (const [i, j] of [
      [88, 80],
      [100, 70],
    ] as const) {
      const x = -55 + (110 * i) / 160;
      const y = -55 + (110 * j) / 160;
      expect(mid.v[j * 161 + i]).toBeCloseTo((m.at([x, y, 0])?.sample(Tm) ?? 0) * Math.hypot(x, y), 5);
    }
    // the last frame holds to the end of the 5.29 s loop, then it starts over
    expect(at("one-emitter-pulse-cut", {}, 5.2)[0]?.label).toBe("ψ·r · 180.0 ns after firing");
    expect(at("one-emitter-pulse-cut", {}, 5.291)[0]?.label).toBe("ψ·r · 0.0 ns after firing");
    // four cycles, then silence: the trace stops at his pulseWidth, 80 ns at 50 MHz, 40 ns at 100 MHz
    const end = xy(at("one-emitter-source-trace", {}, 5.2)[0]);
    expect(end.x.at(-1)).toBe(m.pulseWidth * 1e9);
    expect(end.x.at(-1)).toBeCloseTo(80, 9);
    expect(Math.max(...end.y.map(Math.abs))).toBeGreaterThan(0.5);
    const at100 = xy(at("one-emitter-source-trace", { frequency: 100e6 }, 5.2)[0]);
    const a100 = model(100e6).at([0.5, 0, 0]);
    at100.x.forEach((v, i) => {
      expect(at100.y[i]).toBe(a100.sample(v * 1e-9 + 0.5 / C));
    });
    expect(at100.x.at(-1)).toBeCloseTo(40, 9);
  });

  it.skipIf(!process.env.TM_SLOW)(
    "exchange-rates: ×1, ×38 and ×12,500 from three solves of his analyze()",
    { timeout: 900_000 },
    () => {
      const d = def("exchange-rates");
      expect(d.params).toBeUndefined();
      expect(d.slowSeconds).toBeGreaterThan(0);
      const t0 = performance.now();
      const s = at("exchange-rates");
      console.log(`exchange-rates (three solves): ${((performance.now() - t0) / 1000).toFixed(1)} s`);
      check(s);
      // always the same three points, whatever was drawn before
      expect(s.length).toBe(3);
      expect(at("exchange-rates")).toEqual(s);
      expect(s.map((q) => xy(q).x[0])).toEqual([0, 1, 2]);
      const sw = g("createStasisWave")(g("fieldLab"), g("emittedPulse"), g("temporalCrystal"));
      const crystal = (design: string, lasers: string) => ({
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
        design,
        lasers,
        stasis: { set: "cube8", phasing: "bright", outer: "none", arms: "off", outerDistance: 21 },
      });
      // direct, uncached calls of his analyze for the bare crystal and the Mantle
      const bare = sw.analyze(crystal("none", "standard"), { radial: 28, radius: 46 });
      const shell = sw.analyze(crystal("shell", "standard"), { radial: 28, radius: 46 });
      expect(bare.sites).toBe(250);
      expect(shell.sites).toBe(712);
      expect(lagPerWatt(get, 2).sites).toBe(4738);
      expect(bare.lagPerW).toBeCloseTo(9.8064e-52, 55);
      expect(lagPerWatt(get, 0).lagPerW).toBe(bare.lagPerW);
      expect(xy(s[0]).y[0]).toBe(1);
      expect(xy(s[1]).y[0]).toBe(shell.lagPerW / bare.lagPerW);
      expect(xy(s[1]).y[0]).toBeCloseTo(38.53, 1);
      expect(xy(s[2]).y[0]).toBe(lagPerWatt(get, 2).lagPerW / bare.lagPerW);
      expect(xy(s[2]).y[0]).toBeGreaterThan(12500);
      expect(xy(s[2]).y[0]).toBeLessThan(12630);
      expect(s.map((q) => q.label)).toEqual([
        "×1 Bare Temporal Crystal",
        "×38.5 Temporal Mantle",
        `×${Math.round(xy(s[2]).y[0] ?? 0).toLocaleString("en-US")} Temporal Reflectors`,
      ]);
    },
  );
});
