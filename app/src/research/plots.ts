// Live plots of Austin's models. Every number drawn comes from calling his own functions (fieldLab,
// orbitLab, emittedPulse, ...) through `get`; nothing here re-implements his math. Sliders are bound
// only to inputs his functions already take, with his defaults. Sampling density is the only thing
// chosen here.

import type { PlotSpec, Series } from "@/plot/contract";
import { ROOM_LINE, ROOM_TARGET } from "./engineering";

import { type Any, detailed, type LabGetter, lin, line, log, type PlotDef, RESOLUTION } from "./plot-def";
import { visualPlotDefs } from "./plots-visuals";

export type { LabGetter, PlotDef } from "./plot-def";

const crystalA = (frequency: number) => ({
  pattern: "sc",
  unit: "point",
  spacing: 2.818,
  radius: 11,
  cavity: 0.5,
  strength: "5",
  frequency,
  geometry: "disk",
  cancel: "off",
  coupling: "energy",
  design: "none",
  lasers: "standard",
  stasis: { set: "cube8", phasing: "bright", outer: "none", arms: "off", outerDistance: 21 },
});

let stasisEngine: { get: LabGetter; sw: Any } | null = null;
function stasisWave(get: LabGetter) {
  if (stasisEngine?.get !== get)
    stasisEngine = {
      get,
      sw: get<Any>("createStasisWave")(get("fieldLab"), get("emittedPulse"), get("temporalCrystal")),
    };
  return stasisEngine.sw;
}

const pulse = (get: LabGetter, geometry: string, frequency: number, coupling = "square") =>
  get<Any>("emittedPulse").model(
    { geometry, timing: "focus", frequency, coupling, cancel: "off" },
    get<Any>("fieldLab").C,
  );

const baseDefs: PlotDef[] = [
  // Foundations
  {
    id: "speed-deficit",
    title: "A moving clock's deficit",
    topics: ["two-clocks", "rule-1"],
    source: { file: "lab/model.js", lines: [21, 21] },
    calls: "fieldLab.deficit(β) (sampled at detail × the base count)",
    formulas: ["code-deficit"],
    params: [RESOLUTION],
    axes: { x: { label: "speed β = v/c", sym: "beta" }, y: { label: "deficit δ", sym: "dlt", scale: "log" } },
    series: (get, p) => [
      line("δ(β)", log(1e-4, 0.999, detailed(p, 240)), (b) => get<Any>("fieldLab").deficit(b), {
        sym: "dlt",
      }),
    ],
  },
  {
    id: "black-hole-orbit-clock",
    title: "A clock orbiting a spinning black hole",
    topics: ["black-hole-clocks", "ring-array"],
    source: { file: "lab/orbit-model.js", lines: [26, 80] },
    calls: "orbitLab.kerr(r, spin, inclination, 1.98847e40).meanLoss (sampled at detail × the base count)",
    params: [
      { id: "spin", sym: "spin", label: "spin a", min: 0, max: 0.998, step: 0.001, value: 0.6 },
      {
        id: "inclination",
        sym: "incl",
        label: "inclination ι (rad)",
        min: 0,
        max: 1.5,
        step: 0.01,
        value: 0.2,
      },
      RESOLUTION,
    ],
    axes: {
      x: { label: "orbit radius (GM/c²)", sym: "r", scale: "log" },
      y: { label: "mean clock loss", sym: "Lam" },
    },
    note: "Mass 1.98847e40 kg (10¹⁰ Suns), the Level 8 default in levelEight.setup. Unstable orbits are drawn dashed.",
    series: (get, p) => {
      const O = get<Any>("orbitLab");
      const rs = log(1.5, 60, detailed(p, 200));
      const stable = line(
        "stable",
        rs,
        (r) => {
          const k = O.kerr(r, p.spin, p.inclination, 1.98847e40);
          return k?.stable ? k.meanLoss : null;
        },
        { sym: "Lam" },
      );
      const unstable = line(
        "unstable",
        rs,
        (r) => {
          const k = O.kerr(r, p.spin, p.inclination, 1.98847e40);
          return k && !k.stable ? k.meanLoss : null;
        },
        { sym: "Lam", dashed: true },
      );
      return [stable, unstable];
    },
  },
  // Rules
  {
    id: "steady-wave-lag",
    title: "A steady wave leaves a small mean lag",
    topics: ["rule-2"],
    source: { file: "lab/emitted-pulse.js", lines: [112, 122] },
    calls:
      "emittedPulse.model({geometry:'single',…,coupling:'square'}).steadyLag(A) (sampled at detail × the base count)",
    formulas: ["code-steady-lag", "paper-eq5"],
    params: [RESOLUTION],
    axes: { x: { label: "wave amplitude A", sym: "A" }, y: { label: "mean clock lag", sym: "Lam" } },
    note: "Linear coupling returns 0 for every A (his steadyLag).",
    series: (get, p) => {
      const m = pulse(get, "single", 50e6, "square");
      const lin0 = pulse(get, "single", 50e6, "linear");
      return [
        line("square-root coupling", lin(0, 0.5, detailed(p, 101)), (a) => m.steadyLag(a), { sym: "Lam" }),
        line("linear coupling", lin(0, 0.5, detailed(p, 11)), (a) => lin0.steadyLag(a), { dashed: true }),
      ];
    },
  },
  {
    id: "rectification",
    title: "Rectification by an oscillating mass",
    topics: ["rule-2", "wells-and-waves"],
    source: { file: "lab/temporal-research.js", lines: [121, 125] },
    calls: "temporalResearch.rectification([e…]) (sampled at detail × the base count)",
    formulas: ["code-rectification"],
    params: [RESOLUTION],
    axes: {
      x: { label: "swing ratio e = A/R₀", sym: "ecc" },
      y: { label: "gain over GM/(c²R₀)", scale: "log" },
    },
    series: (get, p) => {
      const rows: Any[] = get<Any>("temporalResearch").rectification(lin(0.01, 0.95, detailed(p, 95)));
      return [
        { kind: "line", label: "meanGain", x: rows.map((r) => r.e), y: rows.map((r) => r.meanGain) },
        {
          kind: "line",
          label: "peakGain",
          x: rows.map((r) => r.e),
          y: rows.map((r) => r.peakGain),
          dashed: true,
        },
      ];
    },
  },
  {
    id: "instant-lag",
    title: "Instantaneous lag vs wave value",
    topics: ["rule-2", "hyper-time-cube"],
    source: { file: "lab/emitted-pulse.js", lines: [121, 122] },
    calls: "emittedPulse.model(…).lag(ψ), .nonlinearLag(ψ) (sampled at detail × the base count)",
    formulas: ["code-lag"],
    params: [RESOLUTION],
    axes: { x: { label: "wave value ψ", sym: "psi" }, y: { label: "lag", sym: "Lam" } },
    series: (get, p) => {
      const sq = pulse(get, "single", 50e6, "square");
      const li = pulse(get, "single", 50e6, "linear");
      const xs = lin(-0.5, 0.5, detailed(p, 201));
      return [
        line("square-root lag", xs, (v) => sq.lag(v), { sym: "Lam" }),
        line("linear lag", xs, (v) => li.lag(v), { dashed: true }),
        line("nonlinear part", xs, (v) => sq.nonlinearLag(v)),
      ];
    },
  },
  // Chambers
  {
    id: "chamber-load",
    title: "Chamber mass increase with drive speed",
    topics: ["time-chamber"],
    source: { file: "lab/model.js", lines: [22, 24] },
    calls: "fieldLab.load(β, source) (sampled at detail × the base count)",
    formulas: ["code-load"],
    params: [RESOLUTION],
    axes: {
      x: { label: "drive speed β", sym: "beta" },
      y: { label: "fractional mass increase ε", sym: "eload", scale: "log" },
    },
    series: (get, p) => {
      const L = get<Any>("fieldLab");
      const xs = log(1e-3, 0.75, detailed(p, 160));
      return ["all", "spheres", "magnets"].map((s) => line(s, xs, (b) => L.load(b, s)));
    },
  },
  {
    id: "chamber-lapse",
    title: "Clock lag across one Time Chamber",
    topics: ["time-chamber"],
    source: { file: "lab/model.js", lines: [225, 316] },
    calls:
      "fieldLab.gravity(configuration(1, β), snapshot(c, phase), x, 0, 0) (sampled at detail × the base count)",
    params: [
      { id: "beta", sym: "beta", label: "drive speed β", min: 0, max: 0.75, step: 0.01, value: 0 },
      { id: "phase", label: "phase", min: 0, max: 1, step: 0.01, value: 0 },
      RESOLUTION,
    ],
    axes: {
      x: { label: "distance from the center x", sym: "r", unit: "m" },
      y: { label: "clock lag Λ", sym: "Lam" },
    },
    series: (get, p) => {
      const L = get<Any>("fieldLab");
      const c = L.configuration(1, p.beta);
      const sc = L.snapshot(c, p.phase);
      return [
        line("lag along x", lin(c.magnetRadius, 3, detailed(p, 300)), (x) => L.gravity(c, sc, x, 0, 0), {
          sym: "Lam",
        }),
      ];
    },
  },
  {
    id: "magnet-field-lag",
    title: "Clock lag from a magnet's field energy",
    topics: ["magnetic-sources", "time-chamber"],
    source: { file: "lab/model.js", lines: [333, 341] },
    calls:
      "fieldLab.dipoleLag({p:[0,0,0], r:.05, axis:[0,0,1]}, x, y, z, tesla) (sampled at detail × the base count)",
    formulas: ["code-dipole"],
    params: [
      { id: "tesla", sym: "Bt", label: "pole field B (T)", min: 0, max: 10, step: 0.1, value: 1 },
      RESOLUTION,
    ],
    axes: {
      x: { label: "distance r", sym: "r", unit: "m", scale: "log" },
      y: { label: "lag Λ", sym: "Lam", scale: "log" },
    },
    series: (get, p) => {
      const L = get<Any>("fieldLab");
      const d = { p: [0, 0, 0], r: 0.05, axis: [0, 0, 1] };
      const rs = log(0.05, 5, detailed(p, 200));
      return [
        line("along the axis", rs, (r) => L.dipoleLag(d, 0, 0, r, p.tesla), { sym: "Lam" }),
        line("in the equator", rs, (r) => L.dipoleLag(d, r, 0, 0, p.tesla), { dashed: true }),
      ];
    },
  },
  {
    id: "chamber-magnets-lag",
    title: "The chamber's magnets: own field-energy lag",
    topics: ["magnetic-sources"],
    source: { file: "lab/temporal-sources.js", lines: [171, 242] },
    calls:
      "temporalSources.terms(build(configuration(1,0), null, 0, defaultSpin(), tesla), null, [x,0,0]).own (sampled at detail × the base count)",
    params: [
      { id: "tesla", sym: "Bt", label: "pole field B (T)", min: 0, max: 10, step: 0.1, value: 1 },
      RESOLUTION,
    ],
    axes: {
      x: { label: "distance x", sym: "r", unit: "m", scale: "log" },
      y: { label: "own lag", sym: "Lam", scale: "log" },
    },
    series: (get, p) => {
      const T = get<Any>("temporalSources");
      const set = T.build(get<Any>("fieldLab").configuration(1, 0), null, 0, T.defaultSpin(), p.tesla);
      return [
        line("own", log(0.06, 5, detailed(p, 160)), (x) => T.terms(set, null, [x, 0, 0]).own, { sym: "Lam" }),
      ];
    },
  },
  {
    id: "breathing-cubes",
    title: "Breathing of the cube network (levels 2–3)",
    topics: ["time-cube"],
    source: { file: "lab/model.js", lines: [126, 129] },
    calls: "fieldLab.breathing(t) (sampled at detail × the base count)",
    params: [RESOLUTION],
    axes: { x: { label: "time t", sym: "t", unit: "s" }, y: { label: "length", unit: "m" } },
    series: (get, p) => {
      const L = get<Any>("fieldLab");
      const ts = lin(0, 5, detailed(p, 200));
      return ["A", "B", "L"].map((k) => line(k, ts, (t) => L.breathing(t)[k]));
    },
  },
  {
    id: "planet-lapse",
    title: "Clock lag through a Time Planet",
    topics: ["time-planet"],
    source: { file: "lab/model.js", lines: [225, 316] },
    calls:
      "fieldLab.gravity(configuration(4, β), snapshot(c, 0), r, 0, 0) (sampled at detail × the base count)",
    params: [
      { id: "beta", sym: "beta", label: "drive speed β", min: 0, max: 0.75, step: 0.01, value: 0 },
      RESOLUTION,
    ],
    axes: { x: { label: "radius r", sym: "r", unit: "m" }, y: { label: "clock lag Λ", sym: "Lam" } },
    series: (get, p) => {
      const L = get<Any>("fieldLab");
      const c = L.configuration(4, p.beta);
      const sc = L.snapshot(c, 0);
      return [line("lag", lin(0, 1e7, detailed(p, 200)), (r) => L.gravity(c, sc, r, 0, 0), { sym: "Lam" })];
    },
  },
  // Orbits
  {
    id: "binary-strain",
    title: "Gravitational-wave strain of the Time Pair",
    topics: ["time-pair", "wells-and-waves"],
    source: { file: "lab/model.js", lines: [397, 402] },
    calls: "fieldLab.radiativeBinary(configuration(5, 0), D) (sampled at detail × the base count)",
    formulas: ["code-binary"],
    params: [RESOLUTION],
    axes: {
      x: { label: "distance D", sym: "Dist", unit: "m", scale: "log" },
      y: { label: "strain h", sym: "h", scale: "log" },
    },
    series: (get, p) => {
      const L = get<Any>("fieldLab");
      const c = L.configuration(5, 0);
      return [line("h", log(2.6e13, 1e18, detailed(p, 160)), (d) => L.radiativeBinary(c, d), { sym: "h" })];
    },
  },
  {
    id: "ring-mean",
    title: "Mean clock lag around the seven-planet ring",
    topics: ["time-ring"],
    source: { file: "lab/model.js", lines: [378, 395] },
    calls: "fieldLab.distantRing(configuration(6, β), r).mean (sampled at detail × the base count)",
    formulas: ["code-ring"],
    params: [
      { id: "beta", sym: "beta", label: "drive speed β", min: 0, max: 0.75, step: 0.01, value: 0 },
      RESOLUTION,
    ],
    axes: {
      x: { label: "distance from the center r", sym: "r", unit: "m", scale: "log" },
      y: { label: "mean lag", sym: "Lam" },
    },
    series: (get, p) => {
      const L = get<Any>("fieldLab");
      const c = L.configuration(6, p.beta);
      return [line("mean", log(6e7, 3e9, detailed(p, 200)), (r) => L.distantRing(c, r).mean, { sym: "Lam" })];
    },
  },
  {
    id: "ring-wave",
    title: "The ring's temporal wave seen by a held clock",
    topics: ["time-ring", "wells-and-waves"],
    source: { file: "lab/model.js", lines: [378, 395] },
    calls: "fieldLab.distantRing(configuration(6, 0), r).delta(φ) (sampled at detail × the base count)",
    params: [
      { id: "r", sym: "r", label: "clock distance r (m)", min: 3.2e8, max: 1.2e9, step: 1e6, value: 6e8 },
      RESOLUTION,
    ],
    axes: { x: { label: "angle φ", unit: "rad" }, y: { label: "lag swing δΛ", sym: "Lam" } },
    series: (get, p) => {
      const d = get<Any>("fieldLab").distantRing(get<Any>("fieldLab").configuration(6, 0), p.r);
      return [line("δ(φ)", lin(0, 2 * Math.PI, detailed(p, 361)), (a) => d.delta(a), { sym: "Lam" })];
    },
  },
  {
    id: "lattice-release",
    title: "Let go and see what falls: the lattice's clocks",
    topics: ["planetary-lattice"],
    source: { file: "assets/sim/lattice-data.js" },
    calls: "latticeTest.frames[i].{years, centerNsHour, nearNsHour, farNsHour}",
    extraScripts: ["assets/sim/lattice-data.js"],
    axes: { x: { label: "years", unit: "yr" }, y: { label: "clock lag", unit: "ns per hour" } },
    note: "His precomputed simulation frames (generator: research-archive/temporal-field-tests/magnetic-lattice/interplanetary-3d/calculate.py).",
    series: (get) => {
      const f: Any[] = get<Any>("latticeTest").frames;
      const x = f.map((r) => r.years);
      return (["centerNsHour", "nearNsHour", "farNsHour"] as const).map((k) => ({
        kind: "line",
        label: k,
        x,
        y: f.map((r) => r[k]),
      }));
    },
  },
  {
    id: "galaxy-clock",
    title: "The galaxy around the Level 8 formation",
    topics: ["ring-array"],
    source: { file: "lab/level8-model.js", lines: [194, 197] },
    calls: "levelEight.galaxy(r_kpc) (sampled at detail × the base count)",
    formulas: ["code-galaxy"],
    params: [RESOLUTION],
    axes: { x: { label: "radius", unit: "kpc" }, y: { label: "clock lag", sym: "Lam", scale: "log" } },
    series: (get, p) => {
      const E = get<Any>("levelEight");
      const rs = lin(0, 100, detailed(p, 201));
      return [
        line("potential", rs, (r) => E.galaxy(r).potential),
        line("motion", rs, (r) => E.galaxy(r).motion, { dashed: true }),
      ];
    },
  },
  {
    id: "einstein-cluster",
    title: "Einstein cluster of cubes (level 9)",
    topics: ["held-structures"],
    source: { file: "lab/clock-designs.js", lines: [206, 242] },
    calls:
      "clockDesigns.cubeCluster({size, cavity}).loss(r), .riderLoss(r) (sampled at detail × the base count)",
    formulas: ["code-lapse-ode"],
    params: [
      { id: "size", label: "size (outer / core radius)", min: 1, max: 1000, step: 1, value: 10 },
      { id: "cavity", label: "cavity radius (m)", min: 100, max: 1e5, step: 100, value: 1000 },
      RESOLUTION,
    ],
    axes: {
      x: { label: "radius r", sym: "r", unit: "m", scale: "log" },
      y: { label: "clock loss", sym: "Lam" },
    },
    series: (get, p) => {
      const c = get<Any>("clockDesigns").cubeCluster({ size: p.size, cavity: p.cavity });
      const rs = log(p.cavity, 3 * c.R, detailed(p, 200));
      return [
        line("held clock", rs, (r) => c.loss(r), { sym: "Lam" }),
        line("rider", rs, (r) => c.riderLoss(r), { dashed: true }),
      ];
    },
  },
  {
    id: "ring-stack",
    title: "Held well + counter-rotating ring stack (levels 10–11)",
    topics: ["held-structures"],
    source: { file: "lab/clock-designs.js", lines: [272, 369] },
    calls: "clockDesigns.heldStack({layers, step}).riderLoss",
    formulas: ["code-ring-stack"],
    params: [
      { id: "step", sym: "stp", label: "ring step (× c)", min: 0.1, max: 0.5, step: 0.05, value: 0.3 },
    ],
    axes: { x: { label: "layers N", sym: "Nl" }, y: { label: "rider clock loss", sym: "Lam" } },
    series: (get, p) => {
      const D = get<Any>("clockDesigns");
      const ns = [1, 2, 3, 5, 7, 10, 14, 20, 28, 40];
      return [
        {
          ...line("riderLoss", ns, (n) => D.heldStack({ layers: n, step: p.step }).riderLoss, { sym: "Lam" }),
          kind: "points",
        } as Series,
      ];
    },
  },
  // Waves
  {
    id: "chamber-beam-sweep",
    title: "Level 12 chamber beam frequency sweep",
    topics: ["hyper-time-cube", "breathing-chamber"],
    source: { file: "lab/clock-rate-sweep-data.js" },
    calls: "clockRateSweepData.readings[i].{inside,target}.extraLagPerHour",
    axes: {
      x: { label: "drive frequency", unit: "Hz", scale: "log" },
      y: { label: "extra lag", unit: "s per hour" },
    },
    note: "His precomputed sweep (generator: research-archive/temporal-field-tests/temporal-geometry.cjs).",
    series: (get) => {
      const r: Any[] = get<Any>("clockRateSweepData").readings;
      const x = r.map((v) => v.frequencyHz);
      return [
        { kind: "line", label: "inside", x, y: r.map((v) => v.inside.extraLagPerHour) },
        { kind: "line", label: "outside target", x, y: r.map((v) => v.target.extraLagPerHour) },
        {
          kind: "line",
          label: "inside, phase reversed",
          x,
          y: r.map((v) => v.inside.phaseReversedExtraLagPerHour),
          dashed: true,
        },
      ];
    },
  },
  {
    id: "emitter-pulse",
    title: "One Temporal Emitter's pulse at a probe",
    topics: ["hyper-time-cube"],
    source: { file: "lab/emitted-pulse.js", lines: [43, 125] },
    calls:
      "emittedPulse.model({geometry:'single', timing:'focus', frequency}).at([x,0,0]).sample(t[, true]) (sampled at detail × the base count)",
    params: [
      { id: "frequency", sym: "f", label: "frequency (Hz)", min: 25e6, max: 100e6, step: 1e6, value: 50e6 },
      { id: "x", sym: "r", label: "probe distance (m)", min: 2, max: 42, step: 1, value: 24 },
      RESOLUTION,
    ],
    axes: { x: { label: "time t", sym: "t", unit: "s" }, y: { label: "wave ψ", sym: "psi" } },
    series: (get, p) => {
      const a = pulse(get, "single", p.frequency).at([p.x, 0, 0]);
      if (!a) return [];
      const ts = lin(a.earliest - 1e-8, a.latest + 1e-8, detailed(p, 500));
      return [
        line("ψ(t)", ts, (t) => a.sample(t), { sym: "psi" }),
        line("envelope", ts, (t) => a.sample(t, true), { dashed: true }),
      ];
    },
  },
  // Lasers
  {
    id: "laser-pulse",
    title: "The Temporal Laser's pulse at the focus",
    topics: ["temporal-laser"],
    source: { file: "lab/emitted-pulse.js", lines: [43, 125] },
    calls:
      "emittedPulse.model({geometry:'dish'|'disk'|'rings', timing:'focus', frequency}).at([24,0,0]).sample(t, true) (sampled at detail × the base count)",
    formulas: ["paper-eq15"],
    params: [
      { id: "frequency", sym: "f", label: "frequency (Hz)", min: 25e6, max: 100e6, step: 1e6, value: 50e6 },
      RESOLUTION,
    ],
    axes: { x: { label: "time t", sym: "t", unit: "s" }, y: { label: "envelope |ψ|", sym: "psi" } },
    series: (get, p) =>
      ["dish", "disk", "rings"].map((g) => {
        const a = pulse(get, g, p.frequency).at([24, 0, 0]);
        return line(g, a ? lin(0, a.latest + 2e-8, detailed(p, 500)) : [], (t) => a?.sample(t, true));
      }),
  },
  {
    id: "laser-beam",
    title: "Steady beam along the axis and across the focus",
    topics: ["temporal-laser", "eight-lasers"],
    source: { file: "lab/emitted-pulse.js", lines: [93, 111] },
    calls:
      "emittedPulse.model({geometry:'dish', timing:'focus', frequency}).steady([x,y,0]) (sampled at detail × the base count)",
    params: [
      { id: "frequency", sym: "f", label: "frequency (Hz)", min: 25e6, max: 100e6, step: 1e6, value: 50e6 },
      RESOLUTION,
    ],
    axes: { x: { label: "position", unit: "m" }, y: { label: "steady |ψ|", sym: "psi" } },
    series: (get, p) => {
      const m = pulse(get, "dish", p.frequency);
      return [
        line("along the axis (x)", lin(-20, 60, detailed(p, 641)), (x) => m.steady([x, 0, 0]), {
          sym: "psi",
        }),
        line(
          "across the focus (y − 0, at x = 24)",
          lin(-12, 12, detailed(p, 481)),
          (y) => m.steady([24, y, 0]),
          {
            dashed: true,
          },
        ),
      ];
    },
  },
  // Crystals
  {
    id: "crystal-gain",
    title: "Energy gain inside Crystal A",
    topics: ["temporal-crystal"],
    source: { file: "lab/stasis-wave.js", lines: [202, 275] },
    calls:
      "createStasisWave(fieldLab, emittedPulse, temporalCrystal).solve(crystalA, frequency).energy([24+x, .37, .21]) / u0",
    formulas: ["code-energy-density", "paper-eq16"],
    heavy: true,
    params: [
      {
        id: "frequency",
        sym: "f",
        label: "frequency (Hz)",
        min: 49.5e6,
        max: 50.5e6,
        step: 0.05e6,
        value: 50e6,
      },
    ],
    axes: {
      x: { label: "distance from the core x", sym: "r", unit: "m" },
      y: { label: "energy gain u/u₀", sym: "uE", scale: "log" },
    },
    note: "Crystal A: simple cubic, spacing 2.818 m, radius 11 m, hollow 0.5 m, strength 5 (his preset). The 0.37/0.21 m offsets avoid his 0.15 m site exclusion.",
    series: (get, p) => {
      const run = stasisWave(get).solve(crystalA(p.frequency), p.frequency);
      return [
        line(
          "u/u₀",
          lin(0, 25, 126),
          (x) => {
            const e = run.energy([24 + x, 0.37, 0.21]);
            return e == null ? null : e / run.u0;
          },
          { sym: "uE" },
        ),
      ];
    },
  },
  {
    id: "crystal-resonance",
    title: "Give the frequency dial a turn: Crystal A's resonance",
    topics: ["temporal-crystal"],
    source: { file: "lab/stasis-search.js", lines: [37, 59] },
    calls: "createStasisWave(…).solve(crystalA, f).core  (the runStasisSpectrum loop, span 1%)",
    heavy: true,
    axes: { x: { label: "frequency", sym: "f", unit: "Hz" }, y: { label: "core energy gain", sym: "uE" } },
    series: (get) => {
      const sw = stasisWave(get);
      const f0 = 50e6;
      const fs = lin(f0 * 0.99, f0 * 1.01, 21);
      return [
        {
          ...line("core", fs, (f) => sw.solve(crystalA(f0), f).core, { sym: "uE" }),
          kind: "points",
        } as Series,
      ];
    },
  },
  // Balance
  {
    id: "focus-profile",
    title: "Hyper-focused waves: clock rate across the store",
    topics: ["temporal-balance"],
    source: { file: "lab/stasis-focus.js", lines: [48, 72] },
    calls: "stasisFocus.create({focus: 10^L, zone, storage: 5.15e-3}, C, G).samples",
    formulas: ["code-focus", "paper-eq22"],
    params: [
      { id: "L", sym: "L", label: "log₁₀ focus", min: 0, max: 14, step: 0.01, value: 7.78 },
      { id: "zone", label: "uniform zone (m)", min: 0.1, max: 100, step: 0.1, value: 1 },
    ],
    axes: {
      x: { label: "radius r", sym: "r", unit: "m", scale: "log" },
      y: { label: "clock rate ν", sym: "nu", scale: "log" },
    },
    series: (get, p) => {
      const L = get<Any>("fieldLab");
      const m = get<Any>("stasisFocus").create(
        { focus: 10 ** p.L, zone: p.zone, storage: 5.15e-3 },
        L.C,
        L.G,
      );
      const s: Any[] = m.samples;
      return [{ kind: "line", label: "ν(r)", sym: "nu", x: s.map((v) => v.r), y: s.map((v) => v.rate) }];
    },
  },
  {
    id: "focus-sweep",
    title: "Focusing harder: core clock and compactness",
    topics: ["temporal-balance"],
    source: { file: "lab/stasis-focus.js", lines: [48, 72] },
    calls: "stasisFocus.create({focus: 10^L}, C, G).{mean, compactness}",
    heavy: true,
    axes: { x: { label: "log₁₀ focus", sym: "L" }, y: { label: "value", scale: "log" } },
    note: "Compactness approaches 3/7 at deep focus (paper eq. 23).",
    series: (get) => {
      const L = get<Any>("fieldLab");
      const F = get<Any>("stasisFocus");
      const ls = lin(0, 14, 15);
      return [
        line("core clock rate", ls, (l) => F.create({ focus: 10 ** l }, L.C, L.G).mean, { sym: "nu" }),
        line("compactness 2GM/(c²R)", ls, (l) => F.create({ focus: 10 ** l }, L.C, L.G).compactness, {
          dashed: true,
        }),
      ];
    },
  },
  {
    id: "nested-shells",
    title: "Level 14 radiation shells: the clock-rate staircase",
    topics: ["time-stasis-chamber", "load-bearing-crystal"],
    source: { file: "lab/stasis-shells.js", lines: [44, 100] },
    calls:
      "stasisShells.create(preset, innerRadius, C, G).frame(.25).rateAt(r) (sampled at detail × the base count)",
    formulas: ["code-shell"],
    params: [
      { id: "innerRadius", sym: "r", label: "inner radius (m)", min: 1, max: 10000, step: 1, value: 1 },
      RESOLUTION,
    ],
    axes: {
      x: { label: "radius r", sym: "r", unit: "m", scale: "log" },
      y: { label: "clock rate", sym: "nu", scale: "log" },
    },
    note: "The 16-shell model the toolkit notes describe; the assembled chamber's final result is the calm-chamber solve.",
    series: (get, p) => {
      const L = get<Any>("fieldLab");
      const S = get<Any>("stasisShells");
      return ["nested", "compact", "radiation"].map((name) => {
        const m = S.create(name, p.innerRadius, L.C, L.G);
        const f = m.frame(0.25);
        return line(name, log(p.innerRadius / 2, m.radius * 4, detailed(p, 300)), (r) => f.rateAt(r));
      });
    },
  },
  // Stasis
  {
    id: "calm-room-rate",
    title: "Clock rate through the assembled Time Stasis Chamber",
    topics: ["time-stasis-chamber", "stored-waves", "room-wall", "outer-wall", "stasis-core"],
    source: { file: "lab/calm-chamber.js", lines: [34, 61] },
    calls: "calmChamber.create(part).rateAt(r, fill) (sampled at detail × the base count)",
    formulas: ["code-calm-exterior"],
    params: [{ id: "fill", sym: "fill", label: "fill", min: 0, max: 1, step: 0.01, value: 1 }, RESOLUTION],
    axes: {
      x: { label: "radius r", sym: "r", unit: "m", scale: "log" },
      y: { label: "clock rate", sym: "nu", scale: "log" },
    },
    note: "Every rate here is his exact static GR solve, exported by studies/calm_export.py into calm-chamber-data.js. Single parts do not depend on fill.",
    series: (get, p) => {
      const C = get<Any>("calmChamber");
      const rs = log(0.3, 3000, detailed(p, 300));
      const all = C.create("calm-all");
      return [
        line("whole chamber", rs, (r) => all.rateAt(r, p.fill), { sym: "nu" }),
        ...["calm-wall", "calm-crystal", "calm-waves", "calm-outer"].map((part) => {
          const m = C.create(part);
          return line(`${m.short ?? part} alone`, rs, (r) => m.rateAt(r, 1), { dashed: true });
        }),
      ];
    },
  },
  {
    id: "calm-room-fill",
    title: "Filling: the room clock as the store fills",
    topics: ["fill", "clock-result"],
    source: { file: "lab/calm-chamber.js", lines: [43, 61] },
    calls:
      "calmChamber.create('calm-all').rateAt(0, fillAt(t)), .elapsed(0, t) (sampled at detail × the base count)",
    params: [RESOLUTION],
    axes: { x: { label: "far-away time t", sym: "t", unit: "s" }, y: { label: "value" } },
    series: (get, p) => {
      const all = get<Any>("calmChamber").create("calm-all");
      const ts = lin(0, all.period, detailed(p, 200));
      return [
        line("room clock rate", ts, (t) => all.rateAt(0, all.fillAt(t)), { sym: "nu" }),
        line("room clock elapsed (s)", ts, (t) => all.elapsed(0, t), { dashed: true }),
      ];
    },
  },
  {
    id: "calm-wave-energy",
    title: "Stored wave energy between the walls",
    topics: ["stored-waves"],
    source: { file: "lab/calm-chamber.js", lines: [61, 62] },
    calls: "calmChamber.create('calm-all').energyAt(r) (sampled at detail × the base count)",
    params: [RESOLUTION],
    axes: {
      x: { label: "radius r", sym: "r", unit: "m", scale: "log" },
      y: { label: "wave energy density", sym: "uE", unit: "J/m³", scale: "log" },
    },
    series: (get, p) => {
      const all = get<Any>("calmChamber").create("calm-all");
      return [
        line(
          "energy",
          log(5, 3000, detailed(p, 300)),
          (r) => {
            const e = all.energyAt(r);
            return e > 0 ? e : null;
          },
          { sym: "uE" },
        ),
      ];
    },
  },
];

/** Every def, unlisted ones included (old ids keep resolving). */
export const allPlotDefs: PlotDef[] = [...baseDefs, ...visualPlotDefs];
/** The defs the library, topic decks and catalog list. */
export const plotDefs: PlotDef[] = allPlotDefs.filter((d) => !d.unlisted);

export const plotDefById = new Map(allPlotDefs.map((d) => [d.id, d]));

export const defaultParams = (d: PlotDef) => Object.fromEntries((d.params ?? []).map((p) => [p.id, p.value]));

/** A PlotSpec from one of his models; `build` re-runs his functions when a slider moves. */
export function makeSpec(d: PlotDef, get: LabGetter, params: Record<string, number> = {}): PlotSpec {
  const p = { ...defaultParams(d), ...params };
  // Plots of the room's clock carry the design point every number in the lab is measured against.
  const goal: Series[] = ROOM_LINE.has(d.id)
    ? [
        {
          kind: "hline",
          label: "Design point: the room at 0.0086 s/s (31 s per outside hour)",
          y: ROOM_TARGET,
        },
      ]
    : [];
  return {
    id: d.id,
    title: d.title,
    dims: d.dims ?? 2,
    axes: d.axes,
    series: [...d.series(get, p, 0), ...goal],
    ...(d.params ? { params: d.params.map((q) => ({ ...q, value: p[q.id] ?? q.value })) } : {}),
    ...((d.params || d.animate) && !d.heavy
      ? { build: (q: Record<string, number>, t: number) => [...d.series(get, { ...p, ...q }, t), ...goal] }
      : {}),
    ...(d.animate ? { animate: true } : {}),
    ...(d.axisRange ? { axisRange: d.axisRange } : {}),
    ...(d.aspect ? { aspect: d.aspect } : {}),
    source: d.source,
    provenance: "computed-from-austins-model",
    note: [`Computed by ${d.calls}.`, d.note].filter(Boolean).join(" "),
  };
}

/** id → (params) => PlotSpec, for a given way of reading his globals. */
export function makePlotFactories(
  get: LabGetter,
): Record<string, (params?: Record<string, number>) => PlotSpec> {
  return Object.fromEntries(
    allPlotDefs.map((d) => [d.id, (params?: Record<string, number>) => makeSpec(d, get, params)]),
  );
}
