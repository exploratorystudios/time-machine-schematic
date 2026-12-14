// Group g3: Temporal Lasers, the Temporal Crystal, the Mantle, the reflectors and the calm room.
// Every plotted number is returned by one of Austin's functions; this file only picks sample points,
// maps the play clock to his time/phase, and forms the ratios his GIFs print.
import type { Series } from "@/plot/contract";
import {
  type Any,
  detailed,
  grid,
  type LabGetter,
  lin,
  line,
  memo,
  memoLast,
  type PlotDef,
  RESOLUTION,
} from "../plot-def";
import { wire } from "./g2";
import type { Difference, Visual } from "./types";

const CORE = [24, 0, 0]; // emitted-pulse.js:5 focus, stasis-wave.js:6 CRYSTAL_CENTER
const F0 = 50e6;
const TAU = 2 * Math.PI;

const lab = (get: LabGetter) => get<Any>("fieldLab");

const pts = (label: string, ps: Any[], extra: Partial<Series> = {}): Series =>
  ({
    kind: "points",
    label,
    x: ps.map((p) => p[0]),
    y: ps.map((p) => p[1]),
    z: ps.map((p) => p[2]),
    ...extra,
  }) as Series;
const pts2 = (label: string, ps: Any[], extra: Partial<Series> = {}): Series =>
  ({ kind: "points", label, x: ps.map((p) => p[0]), y: ps.map((p) => p[1]), ...extra }) as Series;
const path = (label: string, ps: Any[], extra: Partial<Series> = {}): Series =>
  ({
    kind: "line",
    label,
    x: ps.map((p) => p[0]),
    y: ps.map((p) => p[1]),
    z: ps.map((p) => p[2]),
    ...extra,
  }) as Series;
const dist = (a: Any, b: Any) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const span = (c: number, half: number): [number, number] => [c - half, c + half];
/** A sampled circle of radius r about c, in the plane spanned by axes i and j. */
const circle = (c: number[], r: number, i: number, j: number, n = 97) =>
  lin(0, TAU, n).map((a) => {
    const p = [...c];
    p[i] = (c[i] ?? 0) + r * Math.cos(a);
    p[j] = (c[j] ?? 0) + r * Math.sin(a);
    return p;
  });
/** Play clock to a 0..1 loop that reads 0 (the GIF's opening frame) at t = 0. */
const loop = (t: number, seconds: number) => (Math.max(0, t) % seconds) / seconds;
/** The largest |ψ| on a sampled grid: one fixed colour range for every phase of the loop. */
function peak(g: ReturnType<typeof complexGrid>) {
  let m = 0;
  for (let i = 0; i < g.re.length; i++) {
    const a = Math.hypot(g.re[i] ?? 0, g.im[i] ?? 0);
    if (a > m) m = a;
  }
  return m;
}

// ---- his models, built once per reader -----------------------------------------------------------

const dishModel = (get: LabGetter) =>
  memo(get, "g3-dish", () =>
    get<Any>("emittedPulse").model(
      { geometry: "dish", timing: "focus", frequency: F0, coupling: "linear" },
      lab(get).C,
    ),
  );

const crystalA = () => ({
  pattern: "sc",
  unit: "point",
  spacing: 2.818,
  radius: 11,
  cavity: 0.5,
  strength: "5",
  frequency: F0,
  geometry: "disk",
  cancel: "off",
  coupling: "energy",
  design: "none",
  lasers: "standard",
  stasis: { set: "cube8", phasing: "bright", outer: "none", arms: "off", outerDistance: 21 },
});

const MOVED = 0.375; // "Mantle moved out 37.5 cm" (temporal-mantle.gif)

/** A private Level 14 engine (viewer.js:1455). Its design table is its own copy, so the moved Mantle
 * registered here never touches the table his pages read. */
function stasis(get: LabGetter) {
  return memo(get, "g3-sw", () => {
    const sw = get<Any>("createStasisWave")(lab(get), get("emittedPulse"), get("temporalCrystal"));
    sw.designs["shell-out"] = {
      label: `Mantle +${MOVED} m`,
      lasers: "standard",
      // His Mantle cubes, each moved MOVED metres straight out from the core (positions only).
      reps: sw.designs.shell.reps.map((r: number[]) => {
        const n = Math.hypot(...r);
        return r.map((v) => (v * (n + MOVED)) / n);
      }),
    };
    return sw;
  });
}

const MANTLE_CASES = [
  { key: "a", design: "none", name: "Temporal Crystal A alone" },
  { key: "shell", design: "shell", name: "+ Temporal Mantle" },
  { key: "out", design: "shell-out", name: "Mantle moved out 37.5 cm" },
] as const;
const mantleCfg = (design: string) => ({ ...crystalA(), design });
const mantleRun = (get: LabGetter, design: string) =>
  memo(get, `g3-run-${design}`, () => stasis(get).solve(mantleCfg(design)));
const mantleAnalysis = (get: LabGetter, design: string) =>
  memo(get, `g3-analyze-${design}`, () => stasis(get).analyze(mantleCfg(design)));

const reflectorCfg = () => ({ ...crystalA(), design: "reflector", lasers: "mirror" });
const reflectorRun = (get: LabGetter) => memo(get, "g3-run-R", () => stasis(get).solve(reflectorCfg()));
// The same mirror lasers with no cubes at all: a hollow wider than the crystal leaves zero sites.
const bareMirrorRun = (get: LabGetter) =>
  memo(get, "g3-run-bare", () => stasis(get).solve({ ...crystalA(), lasers: "mirror", cavity: 12 }));

const designed = (get: LabGetter) => memo(get, "g3-ds", () => get<Any>("createDesignedStructures")());
const sitesA = (get: LabGetter): Any[] =>
  memo(get, "g3-sitesA", () =>
    get<Any>("temporalCrystal").build({
      pattern: "sc",
      spacing: 2.818,
      radius: 11,
      cavity: 0.5,
      unit: "point",
      center: CORE,
    }),
  );

// Level 13, one beam: the calls of crystalSolve (lab/viewer.js:1268-1277) with the toolkit defaults
// (time_machine.html:167-179).
const ONE = {
  pattern: "sc",
  unit: "point",
  spacing: 3.16,
  radius: 11,
  cavity: 1.24,
  strength: "5",
  geometry: "disk",
  cancel: "off",
  coupling: "square",
};
function oneBeam(get: LabGetter, frequency: number) {
  const L = lab(get);
  const TC = get<Any>("temporalCrystal");
  const beam = get<Any>("emittedPulse").model(
    { geometry: ONE.geometry, timing: "focus", frequency, coupling: ONE.coupling, cancel: ONE.cancel },
    L.C,
  );
  const k = (L.TAU * frequency) / L.C;
  const sites: Any[] = TC.build({
    pattern: ONE.pattern,
    spacing: ONE.spacing,
    radius: ONE.radius,
    cavity: ONE.cavity,
    unit: ONE.unit,
    center: CORE,
  });
  const solution = TC.solve(sites, k, stasis(get).scatteringStrength(ONE, k), beam.steadyWave);
  return { beam, sites, solution, k };
}
/** |ψ|² of a complex amplitude one of his functions returned. */
const intensity = (v: number[]) => (v[0] ?? 0) ** 2 + (v[1] ?? 0) ** 2;
/** The GIF's "× bare beam at the core": his solved amplitude over his bare-beam amplitude, both at the core. */
const coreGain = (r: Any) => intensity(r.solution.field(CORE)) / intensity(r.beam.steadyWave(CORE));

// The toolkit's one-reflector scene (lab/toolkit.js:232-256): same sites, wave number, tuning and
// incident plane wave, handed to his solver.
const SHEET_N = 13;
const SHEET_D = 3;
const SHEET_TUNING = -1.2; // his default chamber tuning (toolkit.js:236)
const SHEET_LAYERS = 3; // the GIF draws three columns of chambers; his scene offers 1, 2 or 3
const SHEET_X: [number, number] = [-21, 21]; // his window XR, ZR (toolkit.js:241)
const SHEET_Z: [number, number] = [-13, 13];
const SHEET_CLAMP = 1.6; // his colour clamp (toolkit.js:267)
function planeWave(get: LabGetter) {
  const L = lab(get);
  const k = (L.TAU * F0) / L.C;
  return { k, inc: (p: number[]) => [Math.cos(k * (p[0] ?? 0)), -Math.sin(k * (p[0] ?? 0))] };
}
function sheet(get: LabGetter, layers: number, tuning: number) {
  const { k, inc } = planeWave(get);
  const sites: number[][] = [];
  const h = (SHEET_N - 1) / 2;
  for (let l = 0; l < layers; l++)
    for (let i = 0; i < SHEET_N; i++)
      for (let j = 0; j < SHEET_N; j++) sites.push([l * SHEET_D, (i - h) * SHEET_D, (j - h) * SHEET_D]);
  return { sites, sol: get<Any>("temporalCrystal").solve(sites, k, tuning, inc) };
}

/** Re and Im of a complex field on a grid, sampled once; frames only turn the phase. */
function complexGrid(
  x: [number, number],
  y: [number, number],
  nx: number,
  ny: number,
  f: (x: number, y: number) => number[] | null,
) {
  const re = new Float32Array(nx * ny);
  const im = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const v = f(x[0] + ((x[1] - x[0]) * i) / (nx - 1), y[0] + ((y[1] - y[0]) * j) / (ny - 1));
      re[j * nx + i] = v ? (v[0] ?? Number.NaN) : Number.NaN;
      im[j * nx + i] = v ? (v[1] ?? Number.NaN) : Number.NaN;
    }
  return { re, im, nx, ny, x, y };
}
/** Re[ψ e^{iωt}] (his convention, temporal-crystal.js:7) at display phase w. */
function atPhase(g: ReturnType<typeof complexGrid>, w: number) {
  const out = new Float32Array(g.re.length);
  const c = Math.cos(w);
  const s = Math.sin(w);
  for (let i = 0; i < out.length; i++) out[i] = (g.re[i] ?? 0) * c - (g.im[i] ?? 0) * s;
  return out;
}
/** temporal-crystal.gif plays one cycle in 32 frames of 0.07 s; here the phase turns continuously. */
const CRYSTAL_CYCLE_SECONDS = 2.24;
/** His reflector scene turns the phase once per 1600 ms (toolkit.js:256). */
const SHEET_CYCLE_SECONDS = 1.6;
const phaseAt = (t: number, seconds: number) => (TAU * Math.max(0, t)) / seconds;
// Grid sizes at 1×; each keeps the earlier coarser grid's points in the set.
export const BEAM_NX = 109; // 1 m, so a frame of his 48-emitter envelope stays under 8 ms
export const BEAM_NY = 103;
export const CRYSTAL_NX = 113; // 0.25 m
export const CRYSTAL_NY = 97;
export const SHEET_NX = 141; // 0.3 m; his toolkit samples 168 × 104 cells (0.25 m)
export const SHEET_NY = 89;
// His chamber dot fill (toolkit.js:272) for the front layer; the GIF draws the back layers fainter.
const CHAMBER_FRONT = "#dceaf7";
const CHAMBER_BACK = "#5a7390";

// The diagonal slice of the Mantle and reflector figures: the plane x − 24 = y through the core,
// which holds four of the eight beam lines. (h, v) are metres along the diagonal and along z.
const slicePoint = (h: number, v: number) => [24 + h / Math.SQRT2, h / Math.SQRT2, v];
const inSlice = (p: Any) => Math.abs(p[0] - 24 - p[1]) < 1e-6;
const toSlice = (p: Any) => [(p[0] - 24) * Math.SQRT2, p[2]];

// One Hyper Time Cube from chamberBeam.frame (the selection clock-rate-experiments.js:209 builds), at rest.
function cube(get: LabGetter, lengthScale: number) {
  const CB = get<Any>("chamberBeam");
  const study = get<Any>("clockRateSweepData");
  const chambers: Any[] = CB.frame(
    lab(get),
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
  // Icosahedron edges: neighbouring corner directions (the test viewer.js:1066 uses), walked along
  // edges only so one polyline draws the whole frame.
  const dirs: number[][] = CB.directions;
  const seen = new Set<string>();
  const walk: number[] = [0];
  const visit = (u: number) => {
    for (let v = 0; v < dirs.length; v++) {
      const key = u < v ? `${u}-${v}` : `${v}-${u}`;
      if (v === u || seen.has(key) || dist(dirs[u], dirs[v]) >= 1.1) continue;
      seen.add(key);
      walk.push(v);
      visit(v);
      walk.push(u);
    }
  };
  visit(0);
  return { chambers, walk };
}
function cubeSeries(get: LabGetter, lengthScale: number, at: number[]): Series[] {
  const { chambers, walk } = cube(get, lengthScale);
  const move = (p: number[]) => p.map((v, m) => v + (at[m] ?? 0));
  const of = (type: string) =>
    chambers.flatMap((c) => c.sources.filter((s: Any) => s.type === type).map((s: Any) => move(s.off)));
  return [
    path(
      "One Hyper Time Cube · One scatterer in the wave model",
      walk.map((i) => move(chambers[i].center)),
      { color: HIS.frame },
    ),
    pts("Twelve Time Chambers · One on each corner", of("body"), { size: 4, color: HIS.blue }),
    pts("chamber centres", of("core"), { size: 2.5, color: HIS.gold }),
  ];
}
const CUBE_SCALE = 0.151; // "Each cube is built at 0.151 scale" (lab/toolkit.js:62)
const CUBE_SITE = [24 + 2.818, 0, 2.818];

/** The GIF's rounding of the clock-drag ratios: "1× / ≈40× / 0.25×". */
export const perWattText = (v: number[]) =>
  v.map((x) => (x >= 10 ? `≈${Number(x.toPrecision(1))}×` : `${Number(x.toPrecision(2))}×`)).join(" / ");

const metres = (label: string, range: [number, number]) => ({ label, unit: "m", range });

// Colours sampled from his GIFs (the same hexes as his toolkit's B, G and outline, toolkit.js:260-272).
const HIS = {
  blue: "#79c8fb", // emitters, chamber spheres
  gold: "#ffd18c", // wave fronts, focus ring, chamber cores
  rim: "#77a2c7", // the dish rim
  path: "#5a83a8", // emitter-to-focus paths
  frame: "#5b7894", // cube frame, outlines
  layer: "#88b5d8", // crystal sites already placed
  newest: "#79e0c6", // the layer just added
  grid: "#426f91", // grid lines inside a layer
  outline: "#55748f", // crystal sphere outline
  mint: "#99edc8", // the focus / central clock marker
  violet: "#c5a5f5", // the crystal circle of eight-temporal-lasers.gif
  aim: "#536580", // aiming lines
};

// ---- plots --------------------------------------------------------------------------------------

const BEAM_NS: [number, number] = [4, 430]; // the first and last clock readings of temporal-beam.gif
const BEAM_FRAMES = 50; // its frame count
const BEAM_SECONDS = 9;
/** The clock of temporal-beam.gif at play time t: 4 to 430 ns (his 50 frames, run continuously). */
export const beamNs = (t: number) =>
  BEAM_NS[0] +
  (Math.min(BEAM_FRAMES - 1, loop(t, BEAM_SECONDS) * BEAM_FRAMES) * (BEAM_NS[1] - BEAM_NS[0])) /
    (BEAM_FRAMES - 1);
const A_SPACING = 2.818;
const A_RADIUS = 11;
const A_CAVITY = 0.5;
const TUNE_STEP_SECONDS = 0.2;

const mantleMaps: PlotDef[] = MANTLE_CASES.map(({ key, design, name }) => ({
  id: `mantle-energy-${key}`,
  title: `Wrap the crystal in a Temporal Mantle: ${name}`,
  topics: ["mantle-and-store"],
  source: { file: "lab/stasis-wave.js", lines: [202, 275] },
  calls: `createStasisWave(fieldLab, emittedPulse, temporalCrystal).solve({...crystalA, design: "${design}"}).energy([24+h/√2, h/√2, v]) / solve(crystalA).energy(core);  .core / solve(crystalA).core, on a (28·detail + 1)² grid`,
  params: [RESOLUTION],
  formulas: ["code-energy-density"],
  heavy: true,
  axes: {
    x: metres("along the cube diagonal h", [-20, 20]),
    y: metres("height z", [-20, 20]),
  },
  note: `Slice through the core that holds four of the eight beam lines. Colour is his wave energy density as a multiple of Crystal A's value at the core, so the centre of each map reads its "core wave intensity ×"; the three maps share one colour range, 0 to the Mantle case's core value.${
    design === "shell-out"
      ? " This case is not a preset of his: the Mantle cubes of designed-structures.js are each moved 0.375 m straight out from the core here (positions only) and handed to his solver; his own script for it is not in the repo. It reproduces the GIF's ×0.42."
      : ""
  }`,
  series: (get, p) => {
    const run = mantleRun(get, design);
    const a = mantleRun(get, "none");
    const coreA: number = memo(get, "g3-core-energy-A", () => a.energy(CORE));
    const top: number = mantleRun(get, "shell").core / a.core;
    const n = detailed(p, 29);
    const map = memoLast(get, `g3-map-${design}`, String(n), () =>
      grid([-20, 20], [-20, 20], n, n, (h, v) => {
        const e = run.energy(slicePoint(h, v));
        return e == null ? null : e / coreA;
      }),
    );
    const flat: Any[] = run.sites.filter(inSlice).map(toSlice);
    const isA = (p: Any) => Math.hypot(p[0], p[1]) <= A_RADIUS + 1e-6;
    return [
      {
        kind: "heatmap",
        sym: "uE",
        label: `${name} · core wave intensity ×${Number((run.core / a.core).toPrecision(2))}`,
        nx: n,
        ny: n,
        x: [-20, 20],
        y: [-20, 20],
        v: map,
        colormap: "magma",
        range: [0, top],
      },
      pts2("Crystal A sites in the slice", flat.filter(isA), { size: 3 }),
      ...(design === "none"
        ? []
        : [
            pts2(
              "Mantle sites in the slice",
              flat.filter((p) => !isA(p)),
              { size: 4 },
            ),
          ]),
      pts2("core", [[0, 0]], { size: 5 }),
    ];
  },
}));

export const defs: PlotDef[] = [
  {
    id: "laser-dish-assembly",
    title: "Build a Temporal Laser around the target",
    topics: ["temporal-laser"],
    source: { file: "lab/emitted-pulse.js", lines: [9, 21] },
    calls:
      'emittedPulse.model({geometry: "dish", timing: "focus", frequency: 50e6, coupling: "linear"}, fieldLab.C).emitters[i].p, .focus, .at(focus).earliest',
    dims: 3,
    axes: {
      x: metres("x (beam axis)", [-50, 50]),
      y: metres("y", [-50, 50]),
      z: metres("z", [-50, 50]),
    },
    note: "The GIF's turntable is a camera move: drag the plot to turn it. The rim is a circle about the focus at his largest emitter distance, in the plane of his rim emitters.",
    series: (get) => {
      const dish = dishModel(get);
      const em: Any[] = dish.emitters.map((e: Any) => e.p);
      const far = Math.max(...em.map((p) => dist(p, dish.focus)));
      const ns = dish.at(dish.focus).earliest * 1e9;
      return [
        pts(`${em.length} emitter centers`, em, { size: 5, color: HIS.blue }),
        pts(
          `focus · ${far.toFixed(1)} m from each to the focus · equal path lengths · ${ns.toFixed(1)} ns travel time`,
          [dish.focus],
          { size: 7, color: HIS.gold },
        ),
        path("rim", circle(dish.focus, far, 1, 2, 361), { color: HIS.rim }),
      ];
    },
  },
  {
    id: "laser-timing-fronts",
    title: "Let the dish do the timing",
    topics: ["temporal-laser"],
    source: { file: "lab/emitted-pulse.js", lines: [43, 49] },
    calls:
      'emittedPulse.model({geometry: "dish", timing: "focus", …}, fieldLab.C).emitters[i].{p, delay}, .at(focus).earliest; front = p + (t − delay) / (arrival − delay) of the way to the focus',
    dims: 3,
    animate: true,
    axes: {
      x: metres("x (beam axis)", [-50, 50]),
      y: metres("y", [-50, 50]),
      z: metres("z", [-50, 50]),
    },
    note: "Each gold dot is the front of one emitter's wave: it leaves at his launch delay and reaches the focus at his arrival time, so it is drawn that fraction of the way along its path. One loop runs from launch to arrival, as in the GIF.",
    series: (get, _p, t) => {
      const dish = dishModel(get);
      const F: number[] = dish.focus;
      const arrive: number = dish.at(F).earliest;
      const now = loop(t, 8) * arrive;
      const em: Any[] = dish.emitters.map((e: Any) => e.p);
      const far = Math.max(...em.map((p) => dist(p, F)));
      const fronts = dish.emitters.map((e: Any) => {
        const s = Math.min(1, Math.max(0, (now - e.delay) / (arrive - e.delay)));
        return e.p.map((v: number, m: number) => v + s * ((F[m] ?? 0) - v));
      });
      return [
        path(
          `equal ${far.toFixed(1)} m wave paths`,
          em.flatMap((p) => [p, F]),
          { color: HIS.path },
        ),
        pts(`all ${em.length} emitters fire together`, em, { size: 4, color: HIS.blue }),
        pts(`wave fronts · ${(now * 1e9).toFixed(0)} ns since launch`, fronts, {
          size: 5,
          sym: "psi",
          color: HIS.gold,
        }),
        pts("focus", [F], { size: 7, color: HIS.gold }),
        path("rim", circle(F, far, 1, 2, 361), { color: HIS.rim }),
      ];
    },
  },
  {
    id: "beam-pulse-slice",
    title: "Fire a Temporal Beam",
    topics: ["temporal-laser"],
    source: { file: "lab/emitted-pulse.js", lines: [52, 92] },
    calls:
      'emittedPulse.model({geometry: "dish", timing: "focus", frequency: 50e6, coupling: "linear"}, fieldLab.C).at([x, y, 0]).sample(t, true), coloured as √min(1, sample / .compareScale) (his viewer, lab/viewer.js:1227), on a (108·detail + 1) × (102·detail + 1) grid',
    params: [RESOLUTION],
    animate: true,
    axes: { x: metres("x (beam axis)", [-36, 72]), y: metres("y", [-51, 51]) },
    note: "Slice through the dish centre. Brightness is his pulse envelope on his own fixed scale: his viewer colours n = min(1, envelope / compareScale) by √n (lab/viewer.js:1227-1228), so values above compareScale sit at the top. Emitters are folded into the slice at their distance from the axis. The clock runs through the GIF's 4 to 430 ns continuously.",
    series: (get, p, t) => {
      const dish = dishModel(get);
      const nx = detailed(p, BEAM_NX);
      const ny = detailed(p, BEAM_NY);
      const at = memoLast(get, "g3-beam-grid", `${nx}x${ny}`, () => {
        const out: Any[] = [];
        for (let j = 0; j < ny; j++)
          for (let i = 0; i < nx; i++)
            out.push(dish.at([-36 + (108 * i) / (nx - 1), -51 + (102 * j) / (ny - 1), 0]));
        return out;
      });
      const ns = beamNs(t);
      const now = ns * 1e-9;
      const v = new Float32Array(nx * ny);
      for (let i = 0; i < v.length; i++) {
        const a = at[i];
        v[i] = a ? Math.sqrt(Math.min(1, a.sample(now, true) / dish.compareScale)) : Number.NaN;
      }
      const folded = dish.emitters.flatMap((e: Any) => {
        const r = Math.hypot(e.p[1], e.p[2]);
        return [
          [e.p[0], r],
          [e.p[0], -r],
        ];
      });
      return [
        {
          kind: "heatmap",
          sym: "psi",
          label: `pulse envelope · ${ns.toFixed(0)} ns · 50 MHz pulse · Four cycles per emitter`,
          nx,
          ny,
          x: [-36, 72],
          y: [-51, 51],
          v,
          colormap: "cividis",
          range: [0, 1],
        },
        pts2("Dish", folded, { size: 3, color: "#79c8fb" }),
        {
          kind: "line",
          label: "beam axis",
          color: "#7c9fb8",
          x: [-36, 72],
          y: [0, 0],
        },
        pts2(`Focus · ${dist(dish.emitters[0].p, dish.focus).toFixed(1)} m to the focus`, [dish.focus], {
          size: 6,
          color: "#dceaf7",
        }),
      ];
    },
  },
  {
    id: "crystal-a-layers",
    title: "Build a Temporal Crystal out of Hyper Time Cubes",
    topics: ["temporal-crystal"],
    source: { file: "lab/temporal-crystal.js", lines: [56, 63] },
    calls:
      'temporalCrystal.build({pattern: "sc", spacing: 2.818, radius: 11, cavity: 0.5, unit: "point", center: [0, 0, 0]})',
    dims: 3,
    animate: true,
    axes: { x: metres("x", [-12, 12]), y: metres("y", [-12, 12]), z: metres("z", [-12, 12]) },
    note: "Crystal A (250 sites). Layers are his sites grouped by their x position, added one at a time; the outline is a sphere of the model radius.",
    series: (get, _p, t) => {
      const built = memo(get, "g3-layers", () => {
        const sites: number[][] = get<Any>("temporalCrystal").build({
          pattern: "sc",
          spacing: A_SPACING,
          radius: A_RADIUS,
          cavity: A_CAVITY,
          unit: "point",
          center: [0, 0, 0],
        });
        const layer = (s: number[]) => Math.round((s[0] ?? 0) / A_SPACING);
        const ids = [...new Set(sites.map(layer))].sort((a, b) => a - b);
        // the GIF's thin lines: his neighbouring sites (one spacing apart) within a layer
        const edges: number[][][] = [];
        for (let i = 0; i < sites.length; i++)
          for (let j = i + 1; j < sites.length; j++)
            if (
              layer(sites[i]!) === layer(sites[j]!) &&
              Math.abs(dist(sites[i], sites[j]) - A_SPACING) < 1e-6
            )
              edges.push([sites[i]!, sites[j]!]);
        const byLast = new Map<number, number[][]>();
        const lines = (upTo: number) => {
          if (!byLast.has(upTo)) byLast.set(upTo, wire(edges.filter(([a]) => layer(a!) <= upTo)));
          return byLast.get(upTo)!;
        };
        return { sites, layer, ids, lines };
      });
      const K = built.ids.length;
      const shownLayers = Math.max(1, Math.min(K, Math.ceil((loop(t, 9) / 0.75) * K)));
      const last = built.ids[shownLayers - 1] ?? 0;
      const shown = built.sites.filter((s) => built.layer(s) <= last);
      const newest = built.sites.filter((s) => built.layer(s) === last);
      return [
        pts(
          `${shownLayers} of ${K} grid layers · ${A_SPACING} m site spacing · ${shown.length} of ${built.sites.length} sites shown`,
          shown,
          { size: 4, color: HIS.layer },
        ),
        path(
          `${A_RADIUS} m model radius`,
          [...circle([0, 0, 0], A_RADIUS, 0, 1, 241), ...circle([0, 0, 0], A_RADIUS, 0, 2, 241)],
          { color: HIS.outline },
        ),
        pts("Hollow core: the center lattice site is empty", [[0, 0, 0]], { size: 6, color: HIS.mint }),
        path("grid lines inside each layer", built.lines(last), { color: HIS.grid }),
        pts("the layer just added", newest, { size: 4.5, color: HIS.newest }),
      ];
    },
  },
  {
    id: "hyper-time-cube-site",
    title: "One Hyper Time Cube per lattice site",
    topics: ["temporal-crystal"],
    source: { file: "lab/chamber-beam.js", lines: [24, 61] },
    calls:
      'temporalCrystal.build(crystalA);  chamberBeam.frame(fieldLab, clockRateSweepData, {lengthScale: 0.151, mass: 1, stationary: true, pattern: "sync", radiusM: 7, …}, 0).chambers',
    dims: 3,
    axes: { x: metres("x", span(24, 12)), y: metres("y", [-12, 12]), z: metres("z", [-12, 12]) },
    note: "The 250 sites of Crystal A, with his Hyper Time Cube drawn in one of them at the 0.151 scale his toolkit states (lab/toolkit.js:62), so it just fills its 2.818 m cell. Zoom into the highlighted site; the full-size cube is the next plot.",
    series: (get) => [
      pts(`${sitesA(get).length} lattice sites · One cube per site`, sitesA(get), { size: 2.5 }),
      pts("Follow the highlighted cube.", [CUBE_SITE], { size: 7 }),
      ...cubeSeries(get, CUBE_SCALE, CUBE_SITE),
    ],
  },
  {
    id: "hyper-time-cube-chambers",
    title: "Twelve Time Chambers, one on each corner",
    topics: ["temporal-crystal"],
    source: { file: "lab/chamber-beam.js", lines: [24, 61] },
    calls:
      'chamberBeam.frame(fieldLab, clockRateSweepData, {lengthScale: 1, mass: 1, stationary: true, pattern: "sync", radiusM: 7, channel: "extraLagPerHour", selected: clockRateSweepData.readings[0]}, 0).chambers',
    dims: 3,
    axes: { x: metres("x", [-9, 9]), y: metres("y", [-9, 9]), z: metres("z", [-9, 9]) },
    note: "The full-size Hyper Time Cube at rest: each chamber's six spheres and its core, at the positions his frame returns. Dot sizes are not to scale.",
    series: (get) => cubeSeries(get, 1, [0, 0, 0]),
  },
  {
    id: "one-beam-crystal-wave",
    title: "Send the beam into the crystal",
    topics: ["temporal-crystal"],
    source: { file: "lab/viewer.js", lines: [1268, 1277] },
    calls:
      'temporalCrystal.solve(temporalCrystal.build({pattern: "sc", spacing: 3.16, radius: 11, cavity: 1.24, unit: "point", center: [24, 0, 0]}), 2π·50e6/c, scatteringStrength, emittedPulse.model({geometry: "disk", frequency: 50e6, …}).steadyWave).field([x, y, 0]), on a (112·detail + 1) × (96·detail + 1) grid',
    params: [RESOLUTION],
    animate: true,
    aspect: "equal",
    axes: { x: metres("x (beam axis)", [10, 38]), y: metres("y", [-12, 12]) },
    note: "The same calls as crystalSolve in his viewer (Level 13, toolkit defaults, 50 MHz). Colour is Re[ψ e^{iωt}] of the complex field his solver returns, on one fixed range of ± the largest |ψ| in the slice; only the phase turns, one cycle per 2.24 s as in the GIF (its 32 frames), run continuously.",
    series: (get, p, t) => {
      const run = memo(get, "g3-one-beam-run", () => oneBeam(get, F0));
      const nx = detailed(p, CRYSTAL_NX);
      const ny = detailed(p, CRYSTAL_NY);
      const r = memoLast(get, "g3-one-beam", `${nx}x${ny}`, () => {
        const field = complexGrid([10, 38], [-12, 12], nx, ny, (x, y) => run.solution.field([x, y, 0]));
        return {
          field,
          top: peak(field),
          inPlane: run.sites.filter((s) => Math.abs(s[2]) < 1e-6),
        };
      });
      return [
        {
          kind: "heatmap",
          sym: "psi",
          label: "steady wave phases in one slice",
          nx: r.field.nx,
          ny: r.field.ny,
          x: r.field.x,
          y: r.field.y,
          v: atPhase(r.field, phaseAt(t, CRYSTAL_CYCLE_SECONDS)),
          colormap: "wave-blue-gold",
          range: [-r.top, r.top],
        },
        // the GIF's colours: white scatterers, a pale outline, the core as a teal ring
        pts2("scatterers", r.inPlane, { size: 3, color: "#ffffff" }),
        {
          kind: "line",
          label: "crystal outline",
          x: circle(CORE, ONE.radius, 0, 1).map((p) => p[0] ?? 0),
          y: circle(CORE, ONE.radius, 0, 1).map((p) => p[1] ?? 0),
          color: "#a9bfd6",
        },
        pts2("Hollow core", [CORE], { size: 6, color: "#8fe0c8" }),
      ];
    },
  },
  {
    id: "one-beam-crystal-tune",
    title: "Give the frequency dial a turn",
    topics: ["temporal-crystal"],
    source: { file: "lab/viewer.js", lines: [1268, 1277] },
    calls:
      "|temporalCrystal.solve(sites, 2πf/c, scatteringStrength, beam.steadyWave).field(core)|² / |beam.steadyWave(core)|², f = 49.00 … 51.00 MHz: the marker on the GIF's 0.05 MHz steps, the curve on 40·detail + 1 frequencies",
    params: [RESOLUTION],
    animate: true,
    axes: {
      x: { label: "frequency", sym: "f", unit: "MHz", range: [49, 51] },
      y: { label: "core intensity (× bare beam)", sym: "psi", range: [0, 250] },
    },
    note: "41 exact solves of the one-beam crystal (spacing 3.16 m, 178 cubes), the same calls as crystalSolve in his viewer, at the GIF's 41 frequencies. The ratio of the two |ψ|² is the one viewer.js:1274-1276 forms inline; it is intensity, not the energy-based core gain of the eight-laser model. The marker steps through the same 41 points as the GIF.",
    series: (get, p, t) => {
      const fs = Array.from({ length: 41 }, (_, i) => (4900 + 5 * i) / 100);
      const gains = memo(get, "g3-tune", () => fs.map((f) => coreGain(oneBeam(get, f * 1e6))));
      const n = detailed(p, 41);
      const curve =
        n === 41
          ? { x: fs, y: gains }
          : memoLast(get, "g3-tune-curve", String(n), () => {
              const x = lin(49, 51, n);
              return { x, y: x.map((f) => coreGain(oneBeam(get, f * 1e6))) };
            });
      const i = t <= 0 ? 0 : Math.floor(t / TUNE_STEP_SECONDS) % fs.length;
      return [
        { kind: "line", sym: "psi", label: "core intensity vs bare beam", x: curve.x, y: curve.y },
        {
          kind: "points",
          label: `${(fs[i] ?? 0).toFixed(2)} MHz · ${(gains[i] ?? 0).toFixed(1)}× bare beam at the core`,
          x: [fs[i] ?? 0],
          y: [gains[i] ?? 0],
          size: 6,
        },
      ];
    },
  },
  {
    id: "eight-lasers-layout",
    title: "Aim eight Temporal Lasers at the crystal",
    topics: ["eight-lasers"],
    source: { file: "lab/stasis-wave.js", lines: [202, 230] },
    calls:
      "createStasisWave(fieldLab, emittedPulse, temporalCrystal).solve(crystalA).{sites, frames[i].toWorld([0, 0, 0])}",
    dims: 3,
    axes: { x: metres("x", span(24, 22)), y: metres("y", [-22, 22]), z: metres("z", [-22, 22]) },
    note: "The eight aiming directions his eight-laser model uses: the centres of its eight compact lasers on the diagonals of a cube around Crystal A. The full-size eight-dish build (about 96 m of room) is described on the page but not modelled, so the markers sit where his model puts its sources.",
    series: (get) => {
      const run = mantleRun(get, "none");
      const centres: Any[] = run.frames.map((f: Any) => f.toWorld([0, 0, 0]));
      return [
        pts("the crystal (Crystal A sites)", run.sites, { size: 2.5, color: HIS.violet }),
        pts(`${centres.length} aiming directions`, centres, { size: 7, color: HIS.blue }),
        path(
          "aiming lines",
          centres.flatMap((p) => [p, CORE]),
          { color: HIS.aim },
        ),
        pts("one focus inside the crystal", [CORE], { size: 5, color: HIS.mint }),
      ];
    },
  },
  {
    id: "one-chamber-wave",
    title: "Make a mirror out of chambers: one chamber",
    topics: ["temporal-reflector"],
    source: { file: "lab/temporal-crystal.js", lines: [66, 122] },
    calls:
      "temporalCrystal.solve([[0, 0, 0]], 2π·50e6/c, −1.2, planeWave).field([x, 1.5, z]), on a (140·detail + 1) × (88·detail + 1) grid",
    params: [RESOLUTION],
    animate: true,
    aspect: "equal",
    axes: { x: metres("x (wave travels →)", SHEET_X), y: metres("z", SHEET_Z) },
    note: "The GIF's left panel, computed with his solver instead of drawn: one chamber in the plane wave of his one-reflector scene (toolkit.js:244), with that scene's default tuning, window, slice 1.5 m off the chamber and ±1.6 colour range.",
    series: (get, p, t) => {
      const sol = memo(get, "g3-one-chamber-sol", () => {
        const { k, inc } = planeWave(get);
        return get<Any>("temporalCrystal").solve([[0, 0, 0]], k, SHEET_TUNING, inc);
      });
      const nx = detailed(p, SHEET_NX);
      const ny = detailed(p, SHEET_NY);
      const g = memoLast(get, "g3-one-chamber", `${nx}x${ny}`, () =>
        complexGrid(SHEET_X, SHEET_Z, nx, ny, (x, z) => sol.field([x, SHEET_D / 2, z])),
      );
      return [
        {
          kind: "heatmap",
          sym: "psi",
          label: "One chamber: breathes with the wave and throws a little back in every direction",
          nx: g.nx,
          ny: g.ny,
          x: g.x,
          y: g.y,
          v: atPhase(g, phaseAt(t, SHEET_CYCLE_SECONDS)),
          colormap: "wave-blue-gold",
          range: [-SHEET_CLAMP, SHEET_CLAMP],
        },
        pts2("the chamber", [[0, 0]], { size: 6, color: CHAMBER_FRONT }),
      ];
    },
  },
  {
    id: "reflector-sheet-wave",
    title: "Make a mirror out of chambers: a sheet, half a wavelength apart",
    topics: ["temporal-reflector"],
    source: { file: "lab/toolkit.js", lines: [232, 256] },
    calls:
      "temporalCrystal.solve(13 × 13 chambers per layer at 3 m, three layers at x = 0, 3, 6 m, 2π·50e6/c, −1.2, planeWave).field([x, 1.5, z]), on a (140·detail + 1) × (88·detail + 1) grid",
    params: [RESOLUTION],
    animate: true,
    aspect: "equal",
    axes: { x: metres("x (wave travels →)", SHEET_X), y: metres("z", SHEET_Z) },
    note: "His toolkit's exact one-reflector solve (sites, wave number, default tuning, incident wave, slice, window and ±1.6 colour range as in toolkit.js:241-267), in place of the GIF's drawn pattern, with three of his layers as the GIF draws three columns. In front of the sheet the wave stands; behind it almost nothing passes.",
    series: (get, p, t) => {
      const s = memo(get, "g3-sheet", () => sheet(get, SHEET_LAYERS, SHEET_TUNING));
      const nx = detailed(p, SHEET_NX);
      const ny = detailed(p, SHEET_NY);
      const field = memoLast(get, "g3-sheet-grid", `${nx}x${ny}`, () =>
        complexGrid(SHEET_X, SHEET_Z, nx, ny, (x, z) => s.sol.field([x, SHEET_D / 2, z])),
      );
      // his draw (toolkit.js:271): every chamber inside the window, projected onto (x, z)
      const dots = s.sites.filter((q) => q[1] === 0 && Math.abs(q[2] ?? 0) <= SHEET_Z[1]);
      return [
        {
          kind: "heatmap",
          sym: "psi",
          label: "incoming + thrown back in front · weaker transmission behind",
          nx: field.nx,
          ny: field.ny,
          x: field.x,
          y: field.y,
          v: atPhase(field, phaseAt(t, SHEET_CYCLE_SECONDS)),
          colormap: "wave-blue-gold",
          range: [-SHEET_CLAMP, SHEET_CLAMP],
        },
        pts2(
          "front layer",
          dots.filter((q) => q[0] === 0).map((q) => [q[0], q[2]]),
          { size: 4, color: CHAMBER_FRONT },
        ),
        pts2(
          "back layers catch what leaks through",
          dots.filter((q) => q[0] !== 0).map((q) => [q[0], q[2]]),
          { size: 3, color: CHAMBER_BACK },
        ),
      ];
    },
  },
  ...(
    [
      { key: "mantle", design: "shell", name: "Temporal Mantle", panel: "Crystal A with the Mantle" },
      { key: "reflector", design: "reflector", name: "reflectors", panel: "Crystal A with the Reflectors" },
    ] as const
  ).map(
    ({ key, design, name, panel }): PlotDef => ({
      id: `sculpt-${key}-sites`,
      title: `Find places for the echoes to come back: the ${name}`,
      topics: ["mantle-and-store"],
      source: { file: "lab/designed-structures.js", lines: [12, 34] },
      calls: `createDesignedStructures().sites("${design}", [24, 0, 0], temporalCrystal.build(crystalA)).{sites, crystalCount}`,
      dims: 3,
      animate: true,
      // one spatial scale for both layouts, as in the GIF
      axes: { x: metres("x", span(24, 41)), y: metres("y", [-41, 41]), z: metres("z", [-41, 41]) },
      note: "Crystal A first, then his added cubes in the order his function returns them (nearest the core first), revealed by radius from 0, as in the GIF. Both layouts are drawn at the same scale.",
      series: (get, _p, t) => {
        const s = memo(get, `g3-sculpt-${design}`, () => designed(get).sites(design, CORE, sitesA(get)));
        const added: Any[] = s.sites.slice(s.crystalCount);
        const n = Math.min(added.length, Math.round((loop(t, 9) / 0.8) * added.length));
        const near = dist(added[0], CORE);
        const far = Math.max(...added.map((p) => dist(p, CORE)));
        const reach =
          key === "mantle"
            ? `${near.toFixed(1)}–${far.toFixed(1)} m from center`
            : `Out to ${far.toFixed(0)} m from center`;
        // the GIF's readout sits on the core series so it is there at 0 added sites too
        return [
          pts(
            `${panel} · ${s.crystalCount}-site core · ${n.toLocaleString("en-US")} of ${added.length.toLocaleString("en-US")} added sites · ${reach}`,
            s.sites.slice(0, s.crystalCount),
            { size: 2.5 },
          ),
          ...(n > 0 ? [pts("added sites", added.slice(0, n), { size: key === "mantle" ? 3.5 : 2 })] : []),
        ];
      },
    }),
  ),
  ...mantleMaps,
  {
    id: "mantle-per-watt",
    title: "Wrap the crystal in a Temporal Mantle: clock drag per watt",
    topics: ["mantle-and-store"],
    source: { file: "lab/stasis-wave.js", lines: [309, 336] },
    calls:
      "createStasisWave(…).analyze({...crystalA, design}).lagPerW / analyze(crystalA).lagPerW;  solve({...crystalA, design}).core / solve(crystalA).core",
    heavy: true,
    slowSeconds: 25,
    axes: {
      x: {
        label: "0 Temporal Crystal A alone · 1 + Temporal Mantle · 2 Mantle moved out 37.5 cm",
        range: [-0.5, 2.5],
      },
      y: { label: "× Crystal A alone", scale: "log" },
    },
    note: "Three of his full analyses with his default options (about 20 s). Case 2 is not a preset of his: his Mantle cubes are each moved 0.375 m straight out from the core here and handed to his solver (his own script for it is not in the repo).",
    series: (get) => {
      const a = mantleAnalysis(get, "none");
      const runA = mantleRun(get, "none");
      const perW = MANTLE_CASES.map((c) => mantleAnalysis(get, c.design).lagPerW / a.lagPerW);
      const core = MANTLE_CASES.map((c) => mantleRun(get, c.design).core / runA.core);
      return [
        {
          kind: "points",
          sym: "Lam",
          label: `${perWattText(perW)} clock drag per watt`,
          x: [0, 1, 2],
          y: perW,
          size: 7,
        },
        {
          kind: "points",
          sym: "uE",
          label: `core wave intensity ${core.map((x) => `×${Number(x.toPrecision(2))}`).join(" / ")}`,
          x: [0, 1, 2],
          y: core,
          size: 5,
        },
      ];
    },
  },
  {
    id: "reflector-slice-sites",
    title: "Make a larger store around the sources",
    topics: ["mantle-and-store"],
    source: { file: "lab/stasis-wave.js", lines: [202, 275] },
    calls:
      'createStasisWave(…).solve({...crystalA, design: "reflector", lasers: "mirror"}).{sites, emitters, frames[i].toWorld([0, 0, 0]), extent}',
    axes: {
      x: metres("along the cube diagonal h", [-42, 42]),
      y: metres("height z", [-42, 42]),
    },
    note: "A slice through his 40 m point-source storage model: the plane through the core that holds four of the eight beam lines. The blue and gold ripples of the GIF are a drawing and are not reproduced.",
    series: (get) => {
      const run = reflectorRun(get);
      const flat = (ps: Any[]) => ps.filter(inSlice).map(toSlice);
      const r = (p: Any) => dist(p, CORE);
      const added: Any[] = run.sites.slice(run.centralCount);
      const lasers: Any[] = flat(run.frames.map((f: Any) => f.toWorld([0, 0, 0])));
      const zig = lasers.flatMap((p) => [[0, 0], p]);
      return [
        pts2("Crystal A sites in the slice", flat(run.sites.slice(0, run.centralCount)), { size: 3 }),
        pts2("close-in layer (added cubes inside 19 m)", flat(added.filter((p) => r(p) < 19)), { size: 3.5 }),
        pts2(`reflector cubes, out to ${run.extent.toFixed(0)} m`, flat(added.filter((p) => r(p) >= 19)), {
          size: 3,
        }),
        pts2("compact modeled emitters", flat(run.emitters.map((e: Any) => e.p)), { size: 2 }),
        {
          kind: "line",
          label: "beam lines in the slice",
          x: zig.map((p) => p[0]),
          y: zig.map((p) => p[1]),
        },
        pts2("core", [[0, 0]], { size: 6 }),
      ];
    },
  },
  {
    id: "reflector-return-fraction",
    title: "Make a larger store around the sources: what the lasers must top up",
    topics: ["mantle-and-store"],
    source: { file: "lab/stasis-wave.js", lines: [279, 288] },
    calls:
      'createStasisWave(…).truePower(solve({...crystalA, design: "reflector", lasers: "mirror"})) and truePower(solve({...crystalA, lasers: "mirror", cavity: 12}))',
    heavy: true,
    slowSeconds: 25,
    axes: {
      x: { label: "0 mirror lasers alone · 1 with the reflectors", range: [-0.5, 1.5] },
      y: { label: "net power leaving", unit: "W", scale: "log" },
    },
    note: 'Two of his truePower results: the net wave power leaving a big sphere, for the same mirror lasers with no cubes (a hollow wider than the crystal) and with the 4,738-cube reflector layout. The percentages are the ratio of those two outputs: ratio inferred from his wording, not a function of his. The GIF\'s "1 mm of placement error keeps 82%" has no script or result file in the repo and is not plotted.',
    series: (get) => {
      const sw = stasis(get);
      const [bare, kept] = memo(get, "g3-return", () => [
        sw.truePower(bareMirrorRun(get)) as number,
        sw.truePower(reflectorRun(get)) as number,
      ]);
      const left = kept / bare;
      return [
        {
          kind: "points",
          label: `Waves trying to leave 100% · Sent back by reflectors ${(100 * (1 - left)).toFixed(2)}% · Topped up by lasers ${(100 * left).toFixed(2)}% (ratio inferred from his wording, not a function of his)`,
          x: [0, 1],
          y: [bare, kept],
          size: 7,
        },
      ];
    },
  },
  {
    id: "reflector-per-watt",
    title: "Make a larger store around the sources: clock drag per watt",
    topics: ["mantle-and-store"],
    source: { file: "lab/stasis-wave.js", lines: [309, 336] },
    calls:
      'createStasisWave(…).analyze({...crystalA, design: "reflector", lasers: "mirror"}, {radial: 28, radius: 46}).lagPerW and analyze(crystalA, {radial: 28, radius: 46}).lagPerW',
    heavy: true,
    slowSeconds: 35,
    axes: {
      x: { label: "0 Crystal A · 1 reflector layout", range: [-0.5, 1.5] },
      y: { label: "clock lag per watt", sym: "Lam", unit: "1/W", scale: "log" },
    },
    note: 'Two of his full analyses, integrated out to 46 m so the whole 40 m layout is inside (about 35 s of computing). The page\'s "about 12,500×" is the ratio of the two.',
    series: (get) => {
      const sw = stasis(get);
      const opt = { radial: 28, radius: 46 };
      const [a, r] = memo(get, "g3-per-watt-R", () => [
        sw.analyze(crystalA(), opt).lagPerW as number,
        sw.analyze(reflectorCfg(), opt).lagPerW as number,
      ]);
      return [
        {
          kind: "points",
          sym: "Lam",
          label: `clock lag per watt · reflectors / Crystal A = ${Math.round(r / a).toLocaleString("en-US")}×`,
          x: [0, 1],
          y: [a, r],
          size: 7,
        },
      ];
    },
  },
  {
    id: "calm-room-rule",
    title: "A slow room can still be a calm room",
    topics: ["rule-6"],
    source: { file: "lab/calm-chamber.js", lines: [42, 63] },
    calls: 'calmChamber.create("calm-all").rateAt(r, fillAt(t)) over calmChamberData.radii',
    animate: true,
    axes: {
      x: { label: "radius r", sym: "r", unit: "m", scale: "log" },
      y: { label: "clock rate", sym: "nu", unit: "s/s", scale: "log" },
    },
    note: "The fill follows his own fillAt over his period (the waves build, then hold), played at a display speed. The flat stretch inside 5 m is the quiet room: the same rate at the middle and at the wall means no force and no tide in his spherical model.",
    series: (get, _p, t) => {
      const ch = memo(get, "g3-calm", () => get<Any>("calmChamber").create("calm-all"));
      const radii: number[] = get<Any>("calmChamberData").radii;
      const fill: number = ch.fillAt(loop(t, 10) * ch.period);
      const clocks = [0.5, 2.5, 4.9];
      return [
        line(
          `clock rate across the chamber · energy around the room ${(100 * fill).toFixed(0)}%`,
          radii,
          (r) => ch.rateAt(r, fill),
          { sym: "nu" },
        ),
        {
          kind: "points",
          sym: "nu",
          label: `every clock in the room runs at ${ch.rateAt(0, fill).toFixed(4)} s/s`,
          x: clocks,
          y: clocks.map((r) => ch.rateAt(r, fill)),
          size: 6,
        },
      ];
    },
  },
];

// ---- the map from his GIFs to those plots ---------------------------------------------------------

const gif = (v: {
  id: string;
  line: number;
  title: string;
  shows: string;
  live: string;
  differences: Difference[];
  sources: string[];
  plots: string[];
  reason?: string;
}): Visual => ({
  id: v.id,
  kind: "gif",
  title: v.title,
  where: `index.html:${v.line}`,
  shows: v.shows,
  live: v.live,
  differences: v.differences,
  sources: v.sources,
  plots: v.plots,
  status: "live",
  ...(v.reason ? { reason: v.reason } : {}),
});

export const visuals: Visual[] = [
  gif({
    id: "temporal-laser-assembly.gif",
    line: 517,
    title: "Build a Temporal Laser around the target",
    shows:
      'A turntable (0° to 360°) of the 48 emitter centres on a hemisphere, the dish rim as a circle and a gold ring at the focus. No axes. Prints "48 emitter centers", "48.1 m from each to the focus", "Equal path lengths", "≈161 ns travel time" and "N° of 360°". No controls.',
    live: "The same 48 emitter centres, the focus and the rim in a 3D box with x, y, z axes in metres; the focus label carries 48.1 m, equal path lengths and the travel time. No controls.",
    differences: [
      {
        severity: "missing-feature",
        text: 'The turntable does not play (the viewer turns the camera), and the "N° of 360°" readout is missing.',
      },
      {
        severity: "value",
        text: "His material: the GIF prints ≈161 ns travel time, but his at(focus).earliest gives 160.4 ns (48.1 m at c); the label prints his 160.4 ns.",
      },
      { severity: "cosmetic", text: "x, y, z axes in metres are added; the GIF has none." },
      {
        severity: "cosmetic",
        text: "The rim is a circle sampled about the focus at his largest emitter distance (48.1 m), in the plane x = 24 where his rim emitters lie; no function of his returns a rim.",
      },
      { severity: "cosmetic", text: "The focus is a dot, not a ring." },
    ],
    sources: [
      "lab/emitted-pulse.js:9 DISH_RADIUS and the 48 DISH_UNITS",
      "lab/emitted-pulse.js:21 positions('dish'), read as model(...).emitters[i].p",
      "lab/emitted-pulse.js:52 at(focus).earliest, the travel time",
    ],
    plots: ["laser-dish-assembly"],
  }),
  gif({
    id: "temporal-laser-timing.gif",
    line: 527,
    title: "Let the dish do the timing",
    shows:
      'The dish from the side: 48 emitters, the rim, a line from every emitter to the focus ring, and gold wave fronts that leave together and meet at the focus; a clock "0 to 161 ns since launch". An inset shows one Hyper Time Cube pulsing ("All 12 corners pulse together", an illustrative motion cycle). No axes, no controls.',
    live: "The 48 emitters, the rim, the 48 paths to the focus and the gold fronts in a 3D box in metres, with the clock in the front label running 0 to 160 ns. No controls.",
    differences: [
      {
        severity: "missing-feature",
        text: "The inset with the pulsing Hyper Time Cube is missing (the GIF calls its motion illustrative); the cube at rest is in hyper-time-cube-chambers.",
      },
      {
        severity: "value",
        text: "His material: the GIF's last frame reads 161 ns, but his arrival time at(focus).earliest is 160.4 ns, so the clock here ends at 160 ns.",
      },
      {
        severity: "cosmetic",
        text: "Each front is drawn at the fraction (t − his delay) / (his arrival − his delay) of its straight path; no function of his returns a front position.",
      },
      { severity: "cosmetic", text: "x, y, z axes in metres are added; the GIF has none." },
      {
        severity: "cosmetic",
        text: "The rim is a circle sampled at his largest emitter distance, as in laser-dish-assembly.",
      },
      { severity: "cosmetic", text: "The focus is a dot, not a ring." },
    ],
    sources: [
      "lab/emitted-pulse.js:43 model(): each emitter's delay with timing 'focus'",
      "lab/emitted-pulse.js:52 at(focus).earliest, the arrival time",
    ],
    plots: ["laser-timing-fronts"],
    reason: "The inset's pulsing cube is an illustrative motion cycle (the GIF says so) and is left out.",
  }),
  gif({
    id: "temporal-beam.gif",
    line: 537,
    title: "Fire a Temporal Beam",
    shows:
      'A 2D slice through the dish centre: brightness is the pulse envelope on a fixed scale; the emitters as blue dots ("Dish"), a thin axis line, the focus ring ("Focus"), a 10 m scale bar and a clock running 4 to 430 ns in 50 frames. Prints "50 MHz pulse", "48.1 m to the focus", "Four cycles per emitter". No controls.',
    live: "The same slice (x −36 to 72 m, y −51 to 51 m) as a heatmap of his pulse envelope on his viewer's fixed scale (√ of envelope / compareScale, capped at 1), the folded emitters in the GIF's blue, the axis line and the focus, with the clock in the label running 4 to 430 ns. One control: Resolution.",
    differences: [
      { severity: "cosmetic", text: "Axes in metres replace the 10 m scale bar." },
      {
        severity: "cosmetic",
        text: "The envelope is sampled every 1 m (109 × 103) at 1×, finer with Resolution. Colour is cividis (navy to yellow) on his viewer's √ scale; the GIF's navy-to-tan ramp is not one of the engine's colormaps.",
      },
      {
        severity: "cosmetic",
        text: "The emitters are folded into the slice at (x, ± distance from the axis), and the slice window was read off the GIF; his script for it is not in the repo.",
      },
      { severity: "cosmetic", text: "The focus is a dot, not a ring." },
    ],
    sources: [
      "lab/emitted-pulse.js:52 model().at(p).sample(t, true), the pulse envelope",
      "lab/emitted-pulse.js:124 compareScale, his display scale",
      "lab/emitted-pulse.js:47 pulseWidth, four cycles",
    ],
    plots: ["beam-pulse-slice"],
  }),
  gif({
    id: "temporal-crystal-assembly.gif",
    line: 548,
    title: "Build a Temporal Crystal out of Hyper Time Cubes",
    shows:
      'Crystal A built layer by layer inside a circle (its 11 m sphere), sites joined by thin grid lines; then the front layers fade and a green marker shows the empty centre site. Prints "N of 7 grid layers", "2.818 m site spacing", "11 m model radius", "N of 250 sites shown", "Hollow core: The center lattice site is empty". No axes, no controls.',
    live: "His 250 sites added layer by layer (21, 58, 103, 147, 192, 229, 250) in a 3D box in metres, in the GIF's colours (placed layers blue, the layer just added mint), thin grid lines joining neighbouring sites of each layer, the 11 m sphere outline and the centre marker, with the same counts in the label. No controls.",
    differences: [
      {
        severity: "cosmetic",
        text: "The grid lines join his sites that sit one spacing apart within a layer; no function of his returns them.",
      },
      {
        severity: "missing-feature",
        text: "The front layers do not fade at the end, and the centre marker is shown from the start instead of appearing last.",
      },
      { severity: "cosmetic", text: "The sphere outline is two great circles, not one silhouette circle." },
      {
        severity: "cosmetic",
        text: "Layers are his sites grouped by x position; the GIF does not say which axis it stacks along.",
      },
      { severity: "cosmetic", text: "x, y, z axes in metres are added; the GIF has none." },
    ],
    sources: [
      "lab/temporal-crystal.js:56 build()",
      "lab/temporal-crystal.js:16 cubic(), the simple-cubic sites",
    ],
    plots: ["crystal-a-layers"],
  }),
  gif({
    id: "crystal-of-hyper-time-cubes.gif",
    line: 552,
    title: "One Hyper Time Cube per lattice site",
    shows:
      'A zoom from the 250 sites of Crystal A, one of them highlighted, into that site: an icosahedron frame with twelve Time Chambers, each a ring of spheres around a gold centre. Then blue bars (incoming wave) and a gold arc (scattered wave), labelled schematic. Prints "250 lattice sites", "One cube per site", "Twelve Time Chambers", "One on each corner", "One scatterer in the wave model". No axes, no controls.',
    live: "Two stills in 3D boxes in metres: the 250 sites with his Hyper Time Cube drawn at one site at his 0.151 scale, and the full-size cube (30-edge frame, 12 chambers of 6 spheres and a core).",
    differences: [
      {
        severity: "missing-feature",
        text: "The zoom from the crystal into one site does not play: it is two separate plots, and the viewer zooms.",
      },
      {
        severity: "missing-feature",
        text: "The blue incoming-wave bars and the gold scattered-wave arc (a schematic drawing in the GIF) are missing; the solved single-scatterer wave is in one-chamber-wave.",
      },
      {
        severity: "value",
        text: "His material: the GIF highlights a site right of centre without saying which one; the cube is drawn at [26.818, 0, 2.818].",
      },
      {
        severity: "cosmetic",
        text: "Spheres and chamber centres are dots of fixed size, not to scale; the GIF draws each chamber with an outline ring.",
      },
      { severity: "cosmetic", text: "x, y, z axes in metres are added; the GIF has none." },
    ],
    sources: [
      "lab/temporal-crystal.js:56 build(), the 250 sites",
      "lab/chamber-beam.js:24 frame(...).chambers, the twelve chambers and their spheres",
      "lab/toolkit.js:62 the 0.151 scale of a cube in its site",
    ],
    plots: ["hyper-time-cube-site", "hyper-time-cube-chambers"],
    reason:
      "The arriving and scattered wave is a drawing (the GIF says so) and nothing computes that picture, so it is left out.",
  }),
  gif({
    id: "temporal-crystal.gif",
    line: 562,
    title: "Send the beam into the crystal",
    shows:
      'A 2D slice of the one-beam driven crystal: blue and amber are opposite phases of the steady wave, oscillating through one cycle on a fixed scale; white dots are the 36 scatterers in the slice; the crystal outline; a "Hollow core" marker. No axes, numbers or controls.',
    live: "The same slice (x 10 to 38 m, y −12 to 12 m) as a heatmap of Re[ψ e^{iωt}] from his solver on one fixed range, the 36 scatterers, the 11 m outline and the hollow-core marker.",
    differences: [
      { severity: "cosmetic", text: "Axes in metres are added; the GIF has none." },
      {
        severity: "cosmetic",
        text: "The field is sampled every 0.25 m (113 × 97) at 1×, finer with Resolution; the Resolution control is added.",
      },
      {
        severity: "cosmetic",
        text: "The colour range is fixed at ± the largest |ψ| in the slice; the GIF does not state its scale.",
      },
      {
        severity: "cosmetic",
        text: "The slice window was read off the GIF (his script for it is not in the repo).",
      },
    ],
    sources: [
      "lab/viewer.js:1268 crystalSolve, the sequence of calls reproduced",
      "lab/temporal-crystal.js:66 solve() and its field()",
      "lab/emitted-pulse.js:95 steadyWave, the incident beam",
    ],
    plots: ["one-beam-crystal-wave"],
  }),
  gif({
    id: "tune-temporal-crystal.gif",
    line: 572,
    title: "Give the frequency dial a turn",
    shows:
      'A line chart: core intensity (0× to 250×, multiples of the bare beam) against frequency (49.0 to 51.0 MHz), 41 points, with a marker stepping along it and the readout "f MHz, N× bare beam at the core" (4.1× at 49.00, 25.2× at 49.55, 135.6× at 50.10, 15.4× at 50.65). No controls.',
    live: "The same 41-point curve on the same axes and ranges, with the marker stepping through the 41 points and the same readout in its label. One control: Resolution, which solves more frequencies between his 41 for the curve.",
    differences: [
      {
        severity: "cosmetic",
        text: "The core ratio is |ψ|² of his solved field over |ψ|² of his bare beam, both at the core, as viewer.js:1274-1276 forms it inline.",
      },
      {
        severity: "cosmetic",
        text: "The curve is drawn whole from the start; the GIF brightens it behind the marker.",
      },
    ],
    sources: [
      "lab/viewer.js:1268 crystalSolve, the sequence of calls reproduced",
      "lab/viewer.js:1274 the |ψ|² ratio at the core",
      "lab/temporal-crystal.js:66 solve()",
    ],
    plots: ["one-beam-crystal-tune"],
  }),
  gif({
    id: "eight-temporal-lasers.gif",
    line: 582,
    title: "Aim eight Temporal Lasers at the crystal",
    shows:
      'A schematic: eight ringed markers on the diagonals of a cube, a line from each to a circle (the crystal) with one focus at its centre. Prints "8 aiming directions", "One focus inside the crystal", "About 96 m of room needed for the full apertures by area". No axes, no controls.',
    live: "The eight aiming directions of his eight-laser model (its laser centres), a line from each to the focus, and Crystal A's 250 sites, in a 3D box in metres.",
    differences: [
      {
        severity: "missing-feature",
        text: '"About 96 m of room needed for the full apertures by area" is missing: it is prose (temporal-mechanics.html:231) and nothing in his code computes it.',
      },
      {
        severity: "cosmetic",
        text: "The markers sit 24 m from the focus, where his model puts its compact sources; the GIF is a schematic with no scale.",
      },
      { severity: "cosmetic", text: "The crystal is drawn as its 250 sites, not as an outline circle." },
      { severity: "cosmetic", text: "x, y, z axes in metres are added; the GIF has none." },
    ],
    sources: [
      "lab/stasis-wave.js:19 STASIS_SETS.cube8, read through solve(...).frames",
      "lab/stasis-wave.js:191 stasisFrame().toWorld",
      "lab/stasis-wave.js:202 solve(), the sites",
    ],
    plots: ["eight-lasers-layout"],
    reason:
      '"About 96 m of room" for full-size dishes is prose only (temporal-mechanics.html:231) and is left out; his model places compact sources 24 m out.',
  }),
  gif({
    id: "temporal-reflector-one.gif",
    line: 593,
    title: "Make a mirror out of chambers",
    shows:
      'Two 2D wave panels, blue and amber for opposite phases, labelled an illustrative wave pattern. Left, "One chamber": a plane wave arrives from the left and one chamber throws a round ripple back. Right, "A sheet, half a wavelength apart": three columns of 7 chambers (the back two fainter), a standing pattern in front and darkness behind. No axes, numbers or controls.',
    live: "Two heatmaps of Re[ψ e^{iωt}] from his solver, on his toolkit scene's window (x −21 to 21 m, z −13 to 13 m) and ±1.6 colour range: one chamber in his plane wave, and his three-layer sheet of 13 × 13 chambers 3 m apart, with the front layer's chambers in his dot outline colour and the back two fainter. One control: Resolution.",
    differences: [
      {
        severity: "missing-feature",
        text: "The wave is the steady state from the first frame; the GIF shows the plane wave arriving first.",
      },
      {
        severity: "value",
        text: "His material: the GIF draws 7 chambers per column, while his toolkit scene (13 × 13 chambers 3 m apart) puts 9 inside its window; the plot shows his 9.",
      },
      {
        severity: "value",
        text: "His material: the GIF draws three columns, while his toolkit scene defaults to Layers 1; Layers 3 is used here to match the GIF.",
      },
      {
        severity: "cosmetic",
        text: "The GIF's pattern is a drawing (it says so); the plots are his exact solve, so the patterns differ in detail.",
      },
      { severity: "cosmetic", text: "The two panels are two separate plots." },
      { severity: "cosmetic", text: "Axes in metres are added; the GIF has none." },
      {
        severity: "cosmetic",
        text: "The field is sampled on a 141 × 89 grid of nodes (0.3 m) at 1×, finer with Resolution; his toolkit samples 168 × 104 cell centres (0.25 m).",
      },
    ],
    sources: [
      "lab/toolkit.js:232 reflectorScene.solve, the sequence of calls reproduced",
      "lab/temporal-crystal.js:66 solve() and its field()",
    ],
    plots: ["one-chamber-wave", "reflector-sheet-wave"],
  }),
  gif({
    id: "temporal-sculptor.gif",
    line: 603,
    title: "Find places for the echoes to come back",
    shows:
      'Two 2D projections at the same scale, each inside a large circle: Crystal A (blue, "250-site core") with the Mantle sites (violet) added on the left and the reflector sites (gold) on the right, revealed by radius. Prints "N of 462 added sites, 11.2–18.7 m from center" and "N of 4,488 added sites, Out to 40 m from center". No axes, no controls.',
    live: "Two 3D plots at the same scale (±41 m): his 250 crystal sites and his added sites revealed nearest first, with the same counts and distances in the label. No controls.",
    differences: [
      { severity: "missing-feature", text: "The large circle around each layout is missing." },
      {
        severity: "cosmetic",
        text: "Each layout is a 3D point cloud the viewer can turn, not a flat projection.",
      },
      {
        severity: "cosmetic",
        text: "The two panels are two separate plots; the count readout is in the label of the crystal series.",
      },
      { severity: "cosmetic", text: "x, y, z axes in metres are added; the GIF has none." },
    ],
    sources: [
      "lab/designed-structures.js:14 designs.shell.reps and designs.reflector.reps",
      "lab/designed-structures.js:12 images(), the 48 mirror images",
      "lab/designed-structures.js:24 sites(), crystal first then added cubes nearest first",
    ],
    plots: ["sculpt-mantle-sites", "sculpt-reflector-sites"],
  }),
  gif({
    id: "temporal-mantle.gif",
    line: 614,
    title: "Wrap the crystal in a Temporal Mantle",
    shows:
      'Three intensity maps on one display scale, glowing gently: "Temporal Crystal A alone" (core wave intensity ×1, 1× clock drag per watt), "+ Temporal Mantle" (×18, ≈40×) and "Mantle moved out 37.5 cm" (×0.42, 0.25×). White dots are the crystal sites in the slice, violet dots the Mantle sites, green the core. No axes, no controls.',
    live: "Three heatmaps of his wave energy density on the slice through the core (h, z from −20 to 20 m), as multiples of Crystal A's core value on one shared colour range, with the crystal sites, Mantle sites and core as dots and the core ×1 / ×18 / ×0.42 in the label; a fourth plot gives the three clock-drag-per-watt ratios.",
    differences: [
      { severity: "missing-feature", text: "The maps do not pulse (the GIF's gentle glow)." },
      {
        severity: "value",
        text: 'His material: "Mantle moved out 37.5 cm" is not a preset of his and his script for it is not in the repo; his Mantle reps (designs.shell.reps), each moved 0.375 m straight out from the core, are registered as a design on a private createStasisWave instance and solved by his solver. It reproduces the GIF\'s ×0.42 and 0.25×.',
      },
      {
        severity: "value",
        text: "His material: the GIF does not state what its maps plot or on what scale; the plots show his energy(p) over Crystal A's energy at the core, linear, 0 to the Mantle case's core value (18.3).",
      },
      { severity: "value", text: "His material: the GIF does not state its slice window; ±20 m is used." },
      {
        severity: "cosmetic",
        text: "The maps are sampled on a 29 × 29 grid at 1× (each point is one of his energy() calls), finer with Resolution.",
      },
      { severity: "cosmetic", text: "The three panels are three separate plots." },
      {
        severity: "cosmetic",
        text: "Clock drag per watt is a separate plot of three points on a log axis (with the core ratios), not a line under each map; it takes about 20 s of his analyze() and is drawn on click.",
      },
      { severity: "cosmetic", text: "Axes in metres are added; the GIF has none." },
    ],
    sources: [
      "lab/stasis-wave.js:202 solve(): energy, core",
      "lab/stasis-wave.js:309 analyze().lagPerW",
      "lab/designed-structures.js:14 designs.shell.reps",
    ],
    plots: ["mantle-energy-a", "mantle-energy-shell", "mantle-energy-out", "mantle-per-watt"],
  }),
  gif({
    id: "temporal-reflector.gif",
    line: 626,
    title: "Make a larger store around the sources",
    shows:
      'A slice through the 40 m point-source storage model: blue Crystal A sites, a violet close-in layer, gold reflector sites, pink bars for the compact modeled emitters on four beam lines, the core, and drawn blue and gold rings moving out and back. Prints "Waves trying to leave 100%", "Sent back by reflectors 99.96%", "Topped up by lasers 0.04%" and "1 mm of placement error keeps 82% of the gain". No axes, no controls.',
    live: "The same slice (h, z from −42 to 42 m) with his sites split the same way, his emitters, the four beam lines and the core; a second plot gives the two net powers behind 99.96% / 0.04%; a third gives clock lag per watt for Crystal A and the reflector layout.",
    differences: [
      {
        severity: "missing-feature",
        text: "The blue and gold rings moving out and back (a drawing in the GIF) are missing.",
      },
      {
        severity: "missing-feature",
        text: '"1 mm of placement error keeps 82% of the gain" is missing: no script or result file for it is in the repo.',
      },
      {
        severity: "value",
        text: "His material: 99.96% / 0.04% has no function of his; it is formed here as the ratio of two of his truePower outputs (mirror lasers alone vs with the reflectors), the reading his wording gives.",
      },
      {
        severity: "cosmetic",
        text: "99.96% and 0.04% are in the label of a separate plot (net power leaving, log axis), not beside the slice.",
      },
      {
        severity: "cosmetic",
        text: 'The clock-lag-per-watt plot (the page\'s "about 12,500×") is added; the GIF does not show it. It takes about 35 s of his analyze() and is drawn on click.',
      },
      {
        severity: "cosmetic",
        text: "The split of the added cubes into a close-in layer and reflectors at 19 m is chosen to match the GIF's colours.",
      },
      { severity: "cosmetic", text: "The emitters are dots, not bars." },
      { severity: "cosmetic", text: "Axes in metres are added; the GIF has none." },
    ],
    sources: [
      "lab/stasis-wave.js:202 solve() with design 'reflector' and mirror lasers",
      "lab/stasis-wave.js:279 truePower()",
      "lab/stasis-wave.js:309 analyze().lagPerW",
      "lab/designed-structures.js:15 designs.reflector.reps",
    ],
    plots: ["reflector-slice-sites", "reflector-return-fraction", "reflector-per-watt"],
    reason:
      'The ripples are a drawing and "1 mm keeps 82% of the gain" has no script or result file; both are left out.',
  }),
  gif({
    id: "calm-room-rule.gif",
    line: 644,
    title: "A slow room can still be a calm room",
    shows:
      'A round room with three identical clocks, a violet halo growing around it and gold ticks outside ("pull outside, inside none"). A bar "Energy around the room" fills from 0 to 100% while "Every clock in the room runs at" falls from 0.5517 to 0.0086 s/s. Prints "Force in the room: zero", "Tide in the room: zero", "Waves reaching the middle: none". No axes, no controls.',
    live: "His clock rate against radius (log axes, s/s against metres) as the fill goes from 0 to 100%, with three clocks inside the 5 m room sitting on the flat stretch; the label gives the energy around the room in % and the rate every clock in the room runs at.",
    differences: [
      {
        severity: "missing-feature",
        text: "The room with three clock faces, the violet halo and the gold pull ticks are missing; the scene is a chart of clock rate against radius.",
      },
      {
        severity: "missing-feature",
        text: '"Force in the room: zero", "Tide in the room: zero" and "Waves reaching the middle: none" are not printed (statements of his spherical model, seen as the flat stretch); the energy bar is a percentage in the label.',
      },
      {
        severity: "value",
        text: "His material: the GIF eases through its fill levels, while his fillAt rises steadily and then holds; the plot follows his fillAt.",
      },
      {
        severity: "value",
        text: "His material: the GIF does not state the clocks' radii or the halo's extent; the clocks sit at r = 0.5, 2.5 and 4.9 m and the curve spans all of his radii (to 3 km).",
      },
    ],
    sources: [
      "lab/calm-chamber.js:42 create('calm-all'): rateAt(r, fill), fillAt(t), period",
      "lab/calm-chamber-data.js calmChamberData.radii, fills, fillRates",
    ],
    plots: ["calm-room-rule"],
    reason:
      '"Force zero, tide zero, no waves in the middle" are statements of his spherical model (the flat stretch of the curve), not separately computed values.',
  }),
];
