// Group tkb: the toolkit's levels 12-15 (time_machine.html) and its one own scene (lab/toolkit.js).
// Every plotted number is returned by one of Austin's functions. This file only picks sample points,
// maps the play clock to his time/phase, turns his select options into integer sliders, and repeats
// the short call sequences his viewer makes (cited at each use).
import type { Param, Series } from "@/plot/contract";
import {
  type Any,
  detailed,
  type LabGetter,
  lin,
  line,
  log,
  memo,
  type PlotDef,
  RESOLUTION,
} from "../plot-def";
import type { Difference, Visual } from "./types";

const C0 = [24, 0, 0]; // CRYSTAL_CENTER, viewer.js:1267 and stasis-wave.js:6 (= emittedPulse focus)
const TAU = 2 * Math.PI;

const lab = (get: LabGetter) => get<Any>("fieldLab");
const study = (get: LabGetter) => get<Any>("clockRateSweepData");

/** One cached value per name: a slider re-solve replaces the last one instead of piling up. */
function slot<T>(get: LabGetter, name: string, key: string, make: () => T): T {
  const s = memo(get, `tkb-slot-${name}`, () => ({ key: "", has: false, value: undefined as T | undefined }));
  if (!s.has || s.key !== key) {
    s.value = make();
    s.key = key;
    s.has = true;
  }
  return s.value as T;
}
/** His select option at an integer slider position. */
const pick = <T>(list: readonly T[], i: number): T =>
  list[Math.max(0, Math.min(list.length - 1, Math.round(i)))] as T;
const on = (v: number) => v >= 0.5;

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
const metres = (label: string, range?: [number, number]) => ({
  label,
  unit: "m",
  ...(range ? { range } : {}),
});
const sci = (v: number, d = 3) => (Number.isFinite(v) ? v.toExponential(d) : "n/a");
const mag = (v: Any) => Math.hypot(v[0], v[1]);

/** His select options, in his order (time_machine.html); the test compares them with the page. */
export const OPTIONS = {
  "beam-array": ["research", "bench"],
  "beam-phase": ["original", "reversed"],
  "beam-rocking": ["full", "control"],
  "beam-layer": ["change", "full"],
  "beam-probe": ["inside", "target"],
  "pulse-geometry": ["disk", "rings", "cylinder", "single", "dish"],
  "pulse-timing": ["focus", "flat"],
  "pulse-frequency": ["25000000", "50000000", "100000000"],
  "pulse-cancel": ["off", "endfire"],
  "pulse-coupling": ["square", "linear"],
  "crystal-pattern": ["sc", "bcc", "fcc", "diamond", "mackay"],
  "crystal-unit": ["point", "icosahedron"],
  "crystal-strength": ["real", "0.1", "0.5", "1", "2", "5", "50"],
  "crystal-geometry": ["disk", "rings", "cylinder"],
  "crystal-cancel": ["off", "endfire"],
  "crystal-coupling": ["square", "linear"],
  "stasis-shell-preset": ["nested", "compact", "breathing", "radiation", "light"],
} as const;

/** One of his select menus: the slider position is the option's index, labelled with his option text. */
const choice = (id: string, label: string, labels: readonly string[], value: number): Param => ({
  id,
  label,
  min: 0,
  max: labels.length - 1,
  step: 1,
  value,
  options: labels.map((text, i) => ({ value: i, label: text })),
});
/** His option texts (time_machine.html), in OPTIONS order; the test compares them with the page. */
export const LABELS = {
  "beam-array": ["Research array · 60,600 tonnes", "Bench-scale equivalent · 484.8 kg"],
  "beam-phase": ["Original", "Reversed"],
  "beam-rocking": ["Both axes", "0.16 Hz axis off"],
  "beam-layer": ["Change with drive on", "Total modeled clock lag"],
  "beam-probe": ["Inside clock", "Outside clock"],
  "pulse-geometry": [
    "Flat disk",
    "Coplanar rings",
    "Short cylinder",
    "One emitter",
    "Hemispherical dish (real size)",
  ],
  "pulse-timing": ["Focus at 24 m", "Fire together"],
  "pulse-frequency": ["25 MHz", "50 MHz", "100 MHz"],
  "pulse-cancel": ["Off", "Rear layer ¼ wavelength behind, ¼ cycle earlier"],
  "pulse-coupling": ["Square-root response", "Linear response"],
  "crystal-pattern": [
    "Simple cubic",
    "Body-centred cubic",
    "Face-centred cubic",
    "Diamond",
    "Icosahedral cluster (Mackay shells)",
  ],
  "crystal-unit": ["One chamber icosahedron (as a point)", "Twelve chambers (full icosahedron)"],
  "crystal-strength": [
    "Real gravity (≈ 5 × 10⁻²⁰)",
    "Weak · 0.1",
    "0.5",
    "1",
    "2",
    "Strong · 5",
    "Near the maximum · 50",
  ],
  "crystal-geometry": ["Flat disk", "Coplanar rings", "Short cylinder"],
  "crystal-cancel": ["Off", "Rear layer ¼ wavelength behind"],
  "crystal-coupling": ["Square-root response", "Linear response"],
  "stasis-shell-preset": [
    "16 stationary shells",
    "63 closer-spaced shells",
    "16 shells · breathing exterior",
    "16 shells · 70% trapped radiation",
    "8 radiation-only shells · unstable",
  ],
} as const satisfies { [K in keyof typeof OPTIONS]: readonly string[] };
/**
 * The frequencies his Frequency menu lists (clock-rate-experiments.js:272, one option per row of
 * clockRateSweepData.readings, labelled `frequencyHz + ' Hz'`); the test compares them with his data.
 */
export const SWEEP_HZ = [
  ...Array.from({ length: 50 }, (_, i) => Number((0.02 * (i + 1)).toFixed(2))),
  2,
  5,
  10,
  20,
];
const SWEEP_LABELS = SWEEP_HZ.map((hz) => `${hz} Hz`);

// ---- Level 12 / Level 15 part 2: twelve chambers on an icosahedron ---------------------------------

const ICOSA_PARAMS: Param[] = [
  choice("array", "Array", LABELS["beam-array"], 0),
  choice("frequency", "Frequency", SWEEP_LABELS, 15),
  choice("phase", "Drive phase", LABELS["beam-phase"], 1),
  choice("rocking", "Array rocking", LABELS["beam-rocking"], 0),
];
const LAYER = choice("layer", "Field", LABELS["beam-layer"], 0);

/** beamSelection (clock-rate-experiments.js:4-17): his controls → the selection chamberBeam.frame takes. */
function beamSel(get: LabGetter, p: Any, extra: Any) {
  const S = study(get);
  const bench = on(p.array);
  const control = on(p.rocking);
  const want: number = pick<Any>(S.readings, p.frequency).frequencyHz;
  // loadFrequencies (clock-rate-experiments.js:269-274): with the 0.16 Hz axis off his menu lists the four
  // frequencies of that control run, keeping the chosen one if it is among them and falling back to 0.32 Hz.
  const rows: Any[] = control ? S.without016HzRocking : S.readings;
  const selected: Any = rows.find((r) => r.frequencyHz === want) ?? rows.find((r) => r.frequencyHz === 0.32);
  return {
    lengthScale: bench ? S.benchLengthScale : 1,
    mass: bench ? S.benchMassKg : S.massKg,
    control,
    channel: on(p.phase ?? 1) ? "phaseReversedExtraLagPerHour" : "extraLagPerHour",
    selected,
    ...extra,
  };
}
/** His play speed for this scene (viewer.js:2671), in drive seconds; a still is his phase 0. */
function beamTime(get: LabGetter, sel: Any, t: number) {
  const period: number = study(get).periodSeconds;
  const f: number = sel.selected.frequencyHz;
  if (t <= 0) return 0;
  return (t * 1000 * Math.min(1 / 9500, 0.8 / (1000 * f * period)) * period) % period;
}
const beamFrame = (get: LabGetter, sel: Any, time: number) =>
  get<Any>("chamberBeam").frame(lab(get), study(get), sel, time);

/** A walk along every edge of the icosahedron (edges as viewer.js:1066-1068 picks them), so one line draws all 30. */
function edgeWalk(get: LabGetter): number[] {
  return memo(get, "tkb-icosa-walk", () => {
    const D: number[][] = get<Any>("chamberBeam").directions;
    const near = (i: number, j: number) => i !== j && dist(D[i], D[j]) < 1.1;
    const done = new Set<string>();
    const seen = new Set<number>([0]);
    const walk = [0];
    const visit = (u: number) => {
      for (let v = 0; v < D.length; v++) {
        const key = u < v ? `${u}-${v}` : `${v}-${u}`;
        if (!near(u, v) || done.has(key)) continue;
        done.add(key);
        walk.push(v);
        if (!seen.has(v)) {
          seen.add(v);
          visit(v);
        }
        walk.push(u);
      }
    };
    visit(0);
    return walk;
  });
}

const icosaCalls = (extra: string, ids: string) =>
  `chamberBeam.frame(fieldLab, clockRateSweepData, {lengthScale, mass (array), control (rocking), channel (phase), selected: readings[frequency]${extra}}, time).${ids}`;

function icosaScene(id: string, title: string, topics: string[], extra: Any, extraText: string): PlotDef {
  const hyper = extra.cornerStroke != null;
  return {
    id,
    title,
    topics,
    source: { file: "lab/chamber-beam.js", lines: [24, 62] },
    calls: icosaCalls(extraText, "{chambers[i].center, chambers[i].sources[j].on, probes, sample(p, true)}"),
    params: hyper ? ICOSA_PARAMS.filter((q) => q.id !== "phase") : ICOSA_PARAMS,
    dims: 3,
    animate: true,
    axes: { x: metres("x", [-11, 11]), y: metres("y", [-11, 11]), z: metres("z", [-11, 11]) },
    note: `Twelve Time Chambers on his icosahedron directions${hyper ? ", 7 m from the centre, all sliding ±0.25 m in step while their spheres breathe in sync (clock-rate-experiments.js:194)" : ", rocking and stroking as in his frequency sweep"}. Played at his own display pace (viewer.js:2671); a still is his phase 0. The two clock readings are his drive-on minus drive-off rate at his two probes. Dot sizes are not to scale; the bench array is one fifth the size and is drawn in the same box.`,
    series: (get, p, t) => {
      const sel = beamSel(get, p, extra);
      const time = beamTime(get, sel, t);
      const f = beamFrame(get, sel, time);
      const src: Any[] = f.chambers.flatMap((c: Any) => c.sources);
      const centers: Any[] = f.chambers.map((c: Any) => c.center);
      const hz: number = sel.selected.frequencyHz;
      return [
        pts(
          `${src.filter((s) => s.type === "body").length} mass spheres`,
          src.filter((s) => s.type === "body").map((s) => s.on),
          { size: 4 },
        ),
        pts(
          `${src.filter((s) => s.type !== "body").length} magnets`,
          src.filter((s) => s.type !== "body").map((s) => s.on),
          { size: 2 },
        ),
        path(
          `icosahedron edges · ${hz} Hz drive · ${time.toFixed(2)} s`,
          edgeWalk(get).map((i) => centers[i]),
        ),
        pts(`${centers.length} chamber centres, ${f.radius.toFixed(3)} m out`, centers, { size: 3 }),
        ...f.probes.map((q: Any) =>
          pts(
            `${q.key === "inside" ? "Inside clock" : "Outside clock"} · ${sci(f.sample(q.p, true) ?? Number.NaN)} vs drive off`,
            [q.p],
            { size: 7, sym: "Lam" },
          ),
        ),
      ];
    },
  };
}

function icosaMap(id: string, title: string, topics: string[], extra: Any, extraText: string): PlotDef {
  const hyper = extra.cornerStroke != null;
  return {
    id,
    title,
    topics,
    source: { file: "lab/chamber-beam.js", lines: [44, 60] },
    calls: `${icosaCalls(extraText, "sample([x, y, 0], layer = change) / differenceScale")}, on a (20·detail + 1)² grid`,
    params: [...(hyper ? ICOSA_PARAMS.filter((q) => q.id !== "phase") : ICOSA_PARAMS), LAYER, RESOLUTION],
    animate: true,
    axes: { x: metres("x"), y: metres("y") },
    note: "The plane z = 0 through the array. Change with drive on is shown in units of his differenceScale, with the colour capped at the ±8 of his legend; the total modeled lag is shown as log₁₀. Holes are points inside a solid, where his sample returns null.",
    series: (get, p, t) => {
      const sel = beamSel(get, p, extra);
      const time = beamTime(get, sel, t);
      const f = beamFrame(get, sel, time);
      const change = !on(p.layer);
      const half = 1.08 * Math.hypot(...(f.probes[1].p as number[]));
      const n = detailed(p, 21);
      const v = new Float32Array(n * n);
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const s = f.sample([-half + (2 * half * i) / (n - 1), -half + (2 * half * j) / (n - 1), 0], change);
          v[j * n + i] =
            s == null
              ? Number.NaN
              : change
                ? Math.max(-8, Math.min(8, s / f.differenceScale))
                : Math.log10(s);
        }
      return [
        {
          kind: "heatmap",
          sym: "Lam",
          label: change
            ? `clock-lag change with drive on, in units of ${sci(f.differenceScale)} · ${time.toFixed(2)} s`
            : `log₁₀ total modeled clock lag · ${time.toFixed(2)} s`,
          nx: n,
          ny: n,
          x: [-half, half],
          y: [-half, half],
          v,
          ...(change ? { range: [-8, 8] as [number, number] } : {}),
        },
        ...f.probes.map((q: Any) =>
          pts2(
            `${q.key === "inside" ? "Inside clock" : "Outside clock"} · ${sci(f.sample(q.p, change) ?? Number.NaN)}`,
            [q.p],
            { size: 6 },
          ),
        ),
      ];
    },
  };
}

const HYPER = { pattern: "sync", radiusM: 7, cornerStroke: 0.25 };
const HYPER_TEXT = ", pattern: 'sync', radiusM: 7, cornerStroke: .25";

// ---- Level 12: the beam (emittedPulse.model) --------------------------------------------------------

const beamParams = (geometry: number, timing: number): Param[] => [
  choice("geometry", "Aperture", LABELS["pulse-geometry"], geometry),
  choice("timing", "Firing pattern", LABELS["pulse-timing"], timing),
  choice("frequency", "Frequency", LABELS["pulse-frequency"], 1),
  choice("cancel", "Back-wave canceller", LABELS["pulse-cancel"], 0),
  choice("coupling", "Clock coupling", LABELS["pulse-coupling"], 0),
];
const BEAM_CALL = "emittedPulse.model({geometry, timing, frequency, coupling, cancel}, fieldLab.C)";
const beamKey = (p: Any) =>
  [p.geometry, p.timing, p.frequency, p.cancel, p.coupling].map(Math.round).join("/");
const beamModel = (get: LabGetter, p: Any) =>
  slot(get, "beam-model", beamKey(p), () =>
    get<Any>("emittedPulse").model(
      {
        geometry: pick(OPTIONS["pulse-geometry"], p.geometry),
        timing: pick(OPTIONS["pulse-timing"], p.timing),
        frequency: Number(pick(OPTIONS["pulse-frequency"], p.frequency)),
        coupling: pick(OPTIONS["pulse-coupling"], p.coupling),
        cancel: pick(OPTIONS["pulse-cancel"], p.cancel),
      },
      lab(get).C,
    ),
  );
/** His single-run scenes (pulse, shells, calm) play phase 0 → 1 once at 1/9500 per ms (viewer.js:2668-2673). */
const once = (t: number) => (t <= 0 ? 0 : Math.min(1, t / 9.5));

/** His heatmap from one of his planes ({nu, nv, at(i, j).db}), x fastest; null cells (inside a source) are holes. */
function hisPlane(g: Any, u0: number, v0: number, step: number) {
  const nx = g.nu + 1;
  const ny = g.nv + 1;
  const v = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[j * nx + i] = g.at(i, j).db ?? Number.NaN;
  return {
    nx,
    ny,
    x: [u0, u0 + g.nu * step] as [number, number],
    y: [v0, v0 + g.nv * step] as [number, number],
    v,
  };
}
/** His page-load Temporal-wave energy menu: the first option, "scalar" (time_machine.html:100). */
const ENERGY_MENU = { element: () => ({ value: "scalar" }) };
/** His sustainedBeam (viewer.js:1112-1134), run on a fresh run state so nothing is shared between plots. */
const beams = new WeakMap<object, Any>();
const hisBeam = (get: LabGetter, m: Any) => {
  if (!beams.has(m))
    beams.set(m, get<(v: Any) => (m: Any) => Any>("his:sustainedBeam|beamRunState")({ beamRunState: {} })(m));
  return beams.get(m);
};
const BEAM_HIS = [
  "sustainedBeam|beamRunState",
  "temporalEnergyFactor|element",
  "temporalEnergyNote|element",
  "rounded",
  "distanceText",
  "sci",
  "lag",
];
/** His number formats (viewer.js:10-49). */
const fmt = (get: LabGetter) => ({
  rounded: get<(v: number) => string>("his:rounded"),
  distanceText: get<(v: number) => string>("his:distanceText"),
  sci: get<(v: number, places?: number) => string>("his:sci"),
  lag: get<(v: number) => string>("his:lag"),
});

function sustained(id: string, title: string, topics: string[], geometry: number, timing: number): PlotDef {
  return {
    id,
    title,
    topics,
    source: { file: "lab/viewer.js", lines: [1112, 1134] },
    calls: `sustainedBeam(${BEAM_CALL}).{axial.at(i, j).db, A, width, back, lag, power, grLag} × temporalEnergyFactor(); .emitters, .probes, .steady(p)`,
    params: [...beamParams(geometry, timing), BEAM_FIELD],
    his: BEAM_HIS,
    animate: true,
    axes: { x: metres("x (beam axis)"), y: metres("y") },
    note: "His own sustainedBeam (viewer.js:1112-1134) run as he wrote it: the axial plane on his grid (every 0.5 m, 0.6 m for the dish), |ψ|² of his steady wave in decibels against the focus, on his colour scale −30 to +3 dB with his −3 dB and −10 dB outlines. The label is his note's numbers in his formats; the beam power and its gravity lag are his, scaled by his energy menu at its page-load setting (free temporal wave), as his note scales them. Emitters are projected onto the slice.",
    series: (get, p, t) =>
      slot(
        get,
        `sustained-${id}`,
        `${beamKey(p)}-${p.field ?? 0}-${(p.field ?? 0) === 1 ? once(t) : 0}`,
        () => {
          const m = beamModel(get, p);
          const dish = m.geometry === "dish";
          const B = hisBeam(get, m);
          const F = fmt(get);
          const factor = get<(v: Any) => () => number>("his:temporalEnergyFactor|element")(ENERGY_MENU)();
          const note = get<(v: Any) => (A: number) => string>("his:temporalEnergyNote|element")(ENERGY_MENU)(
            B.A,
          );
          // viewer.js:1202-1203: the power and gravity sentence of his note.
          const power = B.power * factor;
          const gravity =
            (1.5 * B.power * factor * lab(get).G) / lab(get).C ** 5 < 0.8
              ? `the gravity of that energy would slow the focus clock by ${F.lag(3600 * B.grLag * factor)}`
              : "far past the holding limit: it could not exist";
          const front: Any[] = m.emitters.filter((e: Any) => !e.rear).map((e: Any) => e.p);
          const rear: Any[] = m.emitters.filter((e: Any) => e.rear).map((e: Any) => e.p);
          const field = pick(BEAM_FIELDS, p.field ?? 0);
          const plane = dish ? hisPlane(B.axial, -30, -50, 0.6) : hisPlane(B.axial, -32, -18, 0.5);
          const marks = [
            pts2(`${front.length} emitters`, front, { size: 3 }),
            ...(rear.length ? [pts2(`${rear.length} rear-layer emitters`, rear, { size: 2 })] : []),
            ...m.probes.map((q: Any) =>
              pts2(`${q.label} · |ψ| ${(m.steady(q.p) ?? Number.NaN).toPrecision(4)}`, [q.p], { size: 6 }),
            ),
          ] as Series[];
          if (field !== "energy") return [beamLayer(get, m, B.axial, plane, field, t), ...marks];
          return [
            {
              kind: "heatmap",
              sym: "psi",
              label: `beam intensity vs focus (dB) · ${m.emitters.length} emitters · ${F.rounded(m.frequency / 1e6)} MHz · wavelength ${F.distanceText(m.wavelength)} · Width at the focus: ${F.distanceText(B.width)} · behind the array ${B.back < 0.001 ? "under 0.1%" : `${F.rounded(100 * B.back)}%`} of the focus intensity · at the focus a clock ${m.coupling === "linear" ? "loses nothing on average" : `loses ${F.lag(3600 * B.lag)}`} (amplitude ${B.A.toPrecision(5)}) · ${note}the beam carries ≈ ${F.sci(power)} W; ${gravity}`,
              ...(dish ? hisPlane(B.axial, -30, -50, 0.6) : hisPlane(B.axial, -32, -18, 0.5)),
              range: [-30, 3],
              contours: [-3, -10],
              colormap: "inferno",
            },
            ...marks,
          ] as Series[];
        },
      ),
  };
}

/** The toolkit's beam field buttons (time_machine.html data-beamfield): what the beam plane is coloured by. */
const BEAM_FIELDS = ["energy", "crests", "temporal", "gravity"] as const;
const BEAM_FIELD: Param = {
  id: "field",
  label: "Field layer",
  min: 0,
  max: 3,
  step: 1,
  value: 0,
  options: [
    { value: 0, label: "Wave energy (dB vs focus)" },
    { value: 1, label: "Wave crests (this instant)" },
    { value: 2, label: "Temporal field (clock drag)" },
    { value: 3, label: "Gravity (pull c²|∇D|)" },
  ],
};
/**
 * The other three beam layers on his axial plane, from the same steady wave his sustainedBeam solves:
 * crests are Re(ψ·e^{−iθ}) at θ = 2π·48·phase (his paintBeamField crest, viewer.js:1619); the temporal
 * field is his model.steadyLag(|ψ|), the cycle-average clock drag under the chosen coupling; gravity is
 * c²|∇D| by central differences on that grid (viewer.js:1629-1633).
 */
function beamLayer(get: LabGetter, m: Any, g: Any, plane: Any, field: string, t: number): Series {
  const nx = plane.nx;
  const ny = plane.ny;
  const v = new Float32Array(nx * ny);
  const C = lab(get).C as number;
  if (field === "crests") {
    const th = 2 * Math.PI * 48 * once(t);
    let max = 0;
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const c = g.at(i, j);
        if (c.db === null) {
          v[j * nx + i] = Number.NaN;
          continue;
        }
        max = Math.max(max, Math.hypot(c.re, c.im));
        v[j * nx + i] = c.re * Math.cos(th) - c.im * Math.sin(th);
      }
    // scaled to the focus, not to the spikes beside each emitter (the focus is what the laser is for)
    const focus = m.steady(m.focus) || max || 1;
    for (let q = 0; q < v.length; q++) v[q] = Math.max(-1, Math.min(1, (v[q] as number) / focus));
    return {
      kind: "heatmap",
      sym: "psi",
      label:
        "Wave field ψ at this instant: one colour for crests, the other for troughs; press play to watch them stream to the focus",
      ...plane,
      v,
      range: [-1, 1],
      colormap: "wave-blue-gold",
    } as Series;
  }
  const D = new Float64Array(nx * ny);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const c = g.at(i, j);
      const A = c.db === null ? null : m.steady(c.p);
      D[j * nx + i] = A == null ? Number.NaN : m.steadyLag(A);
    }
  if (field === "temporal") {
    let max = 0;
    for (let q = 0; q < D.length; q++) {
      v[q] = 3600 * (D[q] as number);
      if (Number.isFinite(v[q])) max = Math.max(max, v[q] as number);
    }
    return {
      kind: "heatmap",
      sym: "Lam",
      label: `Temporal drag of a clock held here, cycle average (s per hour, ${m.coupling === "linear" ? "linear coupling: zero on average" : "square-root coupling"}) · ${(3600 * m.steadyLag(m.steady(m.focus))).toPrecision(3)} s/h at the focus, up to ${max.toPrecision(3)} s/h beside an emitter (colour tops out at 1.5× the focus)`,
      ...plane,
      v,
      range: [0, 1.5 * 3600 * m.steadyLag(m.steady(m.focus)) || max],
      colormap: "field-temporal",
    } as Series;
  }
  const step = Math.hypot(...[0, 1, 2].map((k) => g.at(1, 0).p[k] - g.at(0, 0).p[k]));
  let max = 0;
  for (let j = 1; j < ny - 1; j++)
    for (let i = 1; i < nx - 1; i++) {
      const k = j * nx + i;
      const dx = ((D[k + 1] as number) - (D[k - 1] as number)) / (2 * step);
      const dy = ((D[k + nx] as number) - (D[k - nx] as number)) / (2 * step);
      v[k] = C * C * Math.hypot(dx, dy);
      if (Number.isFinite(v[k])) max = Math.max(max, v[k] as number);
    }
  for (let i = 0; i < nx; i++) v[i] = v[(ny - 1) * nx + i] = Number.NaN;
  const sorted = Array.from(v)
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  const top = sorted[Math.floor(0.97 * (sorted.length - 1))] || max;
  for (let j = 0; j < ny; j++) v[j * nx] = v[j * nx + nx - 1] = Number.NaN;
  return {
    kind: "heatmap",
    label: `Gravity of the clock-rate field: the pull c²|∇D| a held object feels (m/s², assumed coupling) · up to ${max.toPrecision(3)} m/s² beside an emitter (colour tops out at the 97th percentile, ${top.toPrecision(3)} m/s²)`,
    ...plane,
    v,
    range: [0, top],
    colormap: "field-gravity",
  } as Series;
}

function pulseCloud(id: string, title: string, topics: string[], geometry: number, timing: number): PlotDef {
  return {
    id,
    title,
    topics,
    source: { file: "lab/emitted-pulse.js", lines: [52, 92] },
    calls: `${BEAM_CALL}.at(p).sample(t, true) / .compareScale on his 31 × 11 × 11 grid; .lag(.at(probe).sample(t))`,
    params: beamParams(geometry, timing),
    dims: 3,
    animate: true,
    axes: { x: metres("x (beam axis)", [-26, 74]), y: metres("y", [-50, 50]), z: metres("z", [-50, 50]) },
    note: "One four-cycle burst on the grid of his pulse view (viewer.js:1208-1260: x −12…48 m every 2 m, y and z every 1.8 m). A dot is drawn where his envelope is at least 1.6% of his display scale, in three size steps. Play fires the pulse once over his own period (about 0.3 µs) in his 9.5 s; a still is his phase 0, before firing.",
    series: (get, p, t) => {
      const m = beamModel(get, p);
      const grid = slot(get, `cloud-${id}`, beamKey(p), () => {
        const ps: number[][] = [];
        const at: Any[] = [];
        for (let i = 0; i <= 30; i++)
          for (let j = -5; j <= 5; j++)
            for (let k = -5; k <= 5; k++) {
              const q = [-12 + 2 * i, 1.8 * j, 1.8 * k];
              const a = m.at(q);
              if (a) {
                ps.push(q);
                at.push(a);
              }
            }
        return { ps, at, probes: m.probes.map((q: Any) => m.at(q.p)) };
      });
      const now = once(t) * m.period;
      const bins: number[][][] = [[], [], []];
      for (let i = 0; i < grid.ps.length; i++) {
        const n = grid.at[i].sample(now, true) / m.compareScale;
        if (n < 0.016) continue;
        (bins[n < 0.2 ? 0 : n < 0.5 ? 1 : 2] as number[][]).push(grid.ps[i] as number[]);
      }
      const firing = (e: Any) => now > e.delay && now < e.delay + m.pulseWidth;
      const lit: Any[] = m.emitters.filter(firing).map((e: Any) => e.p);
      const idle: Any[] = m.emitters.filter((e: Any) => !firing(e)).map((e: Any) => e.p);
      const names = ["envelope 1.6–20% of his display scale", "20–50%", "over 50%"];
      return [
        ...bins.flatMap((b, i) =>
          b.length ? [pts(`${names[i]} · ${b.length} grid points`, b, { size: 2 + 2 * i, sym: "psi" })] : [],
        ),
        ...(lit.length
          ? [pts(`${lit.length} emitters firing · ${(now * 1e9).toFixed(0)} ns`, lit, { size: 4 })]
          : []),
        ...(idle.length
          ? [pts(`${idle.length} emitters idle · ${(now * 1e9).toFixed(0)} ns`, idle, { size: 3 })]
          : []),
        ...m.probes.map((q: Any, i: number) =>
          pts(
            `${q.label} · rate now ${sci(m.lag(grid.probes[i].sample(now)), 2)} · first arrival ${(grid.probes[i].earliest * 1e9).toFixed(1)} ns`,
            [q.p],
            { size: 6 },
          ),
        ),
      ];
    },
  };
}

// ---- Level 13: one beam into a Temporal Crystal ------------------------------------------------------

const L13_PARAMS: Param[] = [
  choice("pattern", "Crystal pattern", LABELS["crystal-pattern"], 0),
  choice("unit", "Each site holds", LABELS["crystal-unit"], 0),
  { id: "spacing", label: "spacing (m)", min: 1, max: 12, step: 0.001, value: 3.16 },
  { id: "radius", sym: "r", label: "crystal radius (m)", min: 3, max: 16, step: 0.5, value: 11 },
  { id: "cavity", label: "hollow core (m)", min: 0, max: 8, step: 0.01, value: 1.24 },
  choice("strength", "Scattering strength per site", LABELS["crystal-strength"], 5),
  { id: "frequency", sym: "f", label: "beam frequency (MHz)", min: 10, max: 150, step: 0.01, value: 50 },
  choice("geometry", "Beam aperture", LABELS["crystal-geometry"], 0),
  choice("cancel", "Back-wave canceller", LABELS["crystal-cancel"], 0),
  choice("coupling", "Clock coupling", LABELS["crystal-coupling"], 0),
];
/** crystalSelection (clock-rate-experiments.js:164-173): his Level 13 controls → the crystal object. */
const crystal13 = (p: Any) => ({
  pattern: pick(OPTIONS["crystal-pattern"], p.pattern),
  unit: pick(OPTIONS["crystal-unit"], p.unit),
  spacing: Math.max(1, p.spacing),
  radius: Math.max(3, Math.min(16, p.radius)),
  cavity: Math.max(0, p.cavity),
  strength: pick(OPTIONS["crystal-strength"], p.strength),
  frequency: 1e6 * Math.max(10, Math.min(150, p.frequency)),
  geometry: pick(OPTIONS["crystal-geometry"], p.geometry),
  cancel: pick(OPTIONS["crystal-cancel"], p.cancel),
  coupling: pick(OPTIONS["crystal-coupling"], p.coupling),
});

/** The engine his workers build (stasis-search.js:9): 600 directions, constants from fieldLab. */
const engine = (get: LabGetter) =>
  memo(get, "tkb-sww", () => {
    const L = lab(get);
    return get<Any>("createStasisWave")(
      { C: L.C, G: L.G, TAU: L.TAU },
      get<Any>("createEmittedPulse")(),
      get<Any>("createTemporalCrystal")(),
      600,
    );
  });

const intensity = (v: Any) => (v ? v[0] ** 2 + v[1] ** 2 : null);
/** The calls of crystalSolve (viewer.js:1268-1277), in his order with his arguments. */
function crystalSolve(
  get: LabGetter,
  c: Any,
  frequency = c.frequency,
  spacing = c.spacing,
  cavity = c.cavity,
) {
  const L = lab(get);
  const TC = get<Any>("temporalCrystal");
  const beam = get<Any>("emittedPulse").model(
    { geometry: c.geometry, timing: "focus", frequency, coupling: c.coupling, cancel: c.cancel },
    L.C,
  );
  const k = (L.TAU * frequency) / L.C;
  const sites: Any[] = TC.build({
    pattern: c.pattern,
    spacing,
    radius: c.radius,
    cavity,
    unit: c.unit,
    center: C0,
  });
  if (sites.length > 900) return { beam, sites, tooMany: true as const };
  const solution = TC.solve(sites, k, engine(get).scatteringStrength(c, k), beam.steadyWave);
  const inten = (q: number[]) => intensity(solution.field(q));
  const inten0 = (q: number[]) => intensity(beam.steadyWave(q));
  return {
    beam,
    sites,
    solution,
    k,
    core: (inten(C0) as number) / (inten0(C0) as number),
    I: inten,
    I0: inten0,
    tooMany: false as const,
  };
}
const CRYSTAL_PROBES = [
  { label: "Crystal core", p: C0 },
  { label: "Between beam and crystal", p: [8, 0, 0] },
  { label: "Past the crystal", p: [44, 0, 0] },
  { label: "Beside the crystal", p: [24, 18, 0] },
  { label: "Behind the beam array", p: [-24, 0, 0] },
]; // crystalProbes, viewer.js:1278-1284
const L13_ARGS =
  "{pattern, spacing, radius, cavity, unit, center: [24, 0, 0]}), 2π·frequency/c, scatteringStrength(strength), emittedPulse.model({geometry, timing: 'focus', frequency, coupling, cancel}).steadyWave)";

// ---- Level 14: the beam-fed crystal -----------------------------------------------------------------

// His preset table (clock-rate-experiments.js:65-78) and stasisPresetConfig (:79-83), copied as data
// because that file reads the page's DOM at load; the test evaluates his text and compares.
const designedBase = {
  pattern: "sc",
  spacing: 2.818,
  cavity: 0.5,
  geometry: "disk",
  frequency: 50,
  arms: "off",
  set: "cube8",
  phasing: "bright",
};
const earlier = (o: Any) => ({
  set: "cube8",
  phasing: "bright",
  pattern: "sc",
  spacing: 2.818,
  cavity: 0.5,
  ...o,
});
export const stasisPresets: Record<string, Any> = {
  best: {
    ...designedBase,
    design: "reflector",
    lasers: "mirror",
    settings: { power: 45.6, rings: 25, tide: 15 },
  },
  R: {
    ...designedBase,
    design: "reflector",
    lasers: "mirror",
    settings: { power: 45.6, rings: 0, tide: 15 },
  },
  S: { ...designedBase, design: "shell", lasers: "standard", settings: { power: 48.1, rings: 0, tide: 15 } },
  P: { ...designedBase, design: "none", lasers: "standard", settings: { power: 49.7, rings: 0, tide: 15 } },
  M: { ...designedBase, design: "none", lasers: "mirror", settings: { power: 47, rings: 0, tide: 12.12 } },
  A: earlier({ geometry: "rings", frequency: 50, arms: "off" }),
  T: earlier({ geometry: "cylinder", frequency: 49.94, arms: "on" }),
  B: earlier({
    set: "ico12",
    phasing: "steady",
    spacing: 2.76,
    cavity: 0.65,
    geometry: "disk",
    frequency: 50,
    arms: "off",
  }),
  C: earlier({
    phasing: "dark",
    pattern: "fcc",
    spacing: 4.674,
    cavity: 0.81,
    geometry: "disk",
    frequency: 50,
    arms: "off",
  }),
  L: earlier({
    set: "axes6",
    phasing: "steady",
    spacing: 3.3,
    cavity: 1.0,
    geometry: "disk",
    frequency: 50,
    arms: "off",
  }),
};
export function stasisPresetConfig(base: Any, preset: Any) {
  const {
    set,
    phasing,
    arms,
    frequency,
    settings: _s,
    design = "none",
    lasers = "standard",
    ...crystal
  } = preset;
  return {
    ...base,
    ...crystal,
    design,
    lasers,
    frequency: frequency * 1e6,
    cancel: "off",
    stasis: { ...base.stasis, set, phasing, arms, outer: "none", outerDistance: 21 },
  };
}
/** applyStasisPreset's base (clock-rate-experiments.js:101) with Level 14's forced coupling (:176). */
export const STASIS_BASE = { radius: 11, unit: "point", strength: "5", coupling: "energy", stasis: {} };
export const PRESET_KEYS = ["best", "R", "S", "P", "M", "A", "T", "B", "C", "L"] as const;
const PRESET_NAMES: Record<string, string> = {
  best: "★ reflectors + 25 rings",
  R: "Temporal reflectors",
  S: "Matched shell (Mantle)",
  P: "Crystal A",
  M: "Crystal A, mirror lasers",
  A: "A · eight ring apertures",
  T: "T · cylinders and arms",
  B: "B · twelve beams",
  C: "C · dark core",
  L: "L · six axes",
};
/** His Structure preset options (time_machine.html:182-186) for PRESET_KEYS, in that order. */
export const PRESET_LABELS = [
  "★ Compact reflector test · symmetric sources, 25 rings",
  "Temporal reflectors · core alone, no rings",
  "Matched shell · 712 cubes, standard lasers",
  "Plain crystal A pushed to the same depth",
  "Compact symmetric sources · plain Crystal A",
  "A · eight ring apertures, no arms",
  "T · cylinders and arms at 49.94 MHz",
  "B · twelve beams, steady phasing",
  "C · eight beams, dark core",
  "Original six-axis geometry",
] as const;
const PRESET = choice("preset", "Structure preset", PRESET_LABELS, 5);
const presetConfig = (p: Any) => stasisPresetConfig(STASIS_BASE, stasisPresets[pick(PRESET_KEYS, p.preset)]);
const presetSettings = (p: Any) => ({
  power: 47,
  rings: 0,
  tide: 12.12,
  ...(stasisPresets[pick(PRESET_KEYS, p.preset)].settings ?? {}),
}); // applyStasisPreset, clock-rate-experiments.js:102

/** stasisCandidates (clock-rate-experiments.js:103-143): the designs his "Find best under limits" compares. */
export function stasisCandidates(base: Any): [string, Any][] {
  const a = stasisPresets.A;
  const t = stasisPresets.T;
  const entries: [string, Any][] = (
    [
      ["Eight ring apertures, no arms", a],
      ["Eight ring apertures, 49.95 MHz", { ...a, frequency: 49.95 }],
      ["Eight ring apertures, 49.96 MHz", { ...a, frequency: 49.96 }],
      ["Eight ring apertures, 49.97 MHz", { ...a, frequency: 49.97 }],
      ["Eight ring apertures, 49.98 MHz", { ...a, frequency: 49.98 }],
      ["Eight disks, no arms", { ...a, geometry: "disk" }],
      ["Eight disks with arms", { ...a, geometry: "disk", arms: "on" }],
      ["Eight cylinders with arms, 49.94 MHz", t],
      ["Eight cylinders with arms, 49.93 MHz", { ...t, frequency: 49.93 }],
      ["Eight cylinders with arms, 50 MHz", { ...t, frequency: 50 }],
      ["Eight cylinders with arms, 2.814 m spacing", { ...t, frequency: 50, spacing: 2.814 }],
      ["Eight disks, dark-core phasing", { ...a, geometry: "disk", phasing: "dark" }],
      ["Eight rings, steady phasing", { ...a, phasing: "steady" }],
      ["Body-centred cubic, eight disks", { ...a, geometry: "disk", pattern: "bcc", spacing: 3.3 }],
      ["Diamond, eight disks", { ...a, geometry: "disk", pattern: "diamond", spacing: 3.16 }],
      ["Icosahedral lattice, eight disks", { ...a, geometry: "disk", pattern: "mackay", spacing: 3.5 }],
      ["Twelve beams, steady phasing", stasisPresets.B],
      ["Face-centred cubic, dark core", stasisPresets.C],
      ["Six-axis geometry", stasisPresets.L],
      ["Compact symmetric sources, plain Crystal A", stasisPresets.M],
      ["Matched shell, 712 cubes", stasisPresets.S],
      ["Temporal reflectors, compact symmetric sources", stasisPresets.R],
    ] as [string, Any][]
  ).map(([label, preset]) => [label, stasisPresetConfig(base, preset)]);
  const seen = new Set<string>();
  return entries.filter(([, config]) => {
    const key = JSON.stringify(config);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const run14 = (get: LabGetter, cfg: Any) =>
  memo(get, `tkb-run-${JSON.stringify(cfg)}`, () => engine(get).solve(cfg));
/** What his analysis worker runs (stasis-search.js:14, radius = STASIS_ANALYSIS_RADIUS, viewer.js:1458). */
const analysis = (get: LabGetter, cfg: Any) =>
  memo(get, `tkb-analyze-${JSON.stringify(cfg)}`, () => engine(get).analyze(cfg, { radius: 46, radial: 36 }));
const WEAK_LAG = 0.05; // STASIS_WEAK_LAG, viewer.js:1458

/** Level 15's wave-solved designs (crystalSelection, clock-rate-experiments.js:156-160). */
export const CHARGE_KEYS = ["charge-crystal", "charge-reflectors", "charge-shifted"] as const;
/** His Component options for CHARGE_KEYS (time_machine.html:147-149). */
export const CHARGE_LABELS = [
  "5 · Temporal Crystal · best design’s 36 inner chambers",
  "6 · Temporal Reflectors · best design’s 5,058 outer chambers",
  "7 · Time Stasis Chamber · retuned + shifted at 1/1000 of its own gravity",
] as const;
const DESIGN = choice("design", "Component", CHARGE_LABELS, 0);
export const chargeConfig = (design: string) => ({
  pattern: "sc",
  unit: "point",
  spacing: 1.4,
  radius: 11,
  cavity: 0.5,
  strength: "5",
  frequency: 50e6,
  geometry: "disk",
  cancel: "off",
  coupling: "energy",
  design,
  lasers: "mirror",
  stasis: { set: "cube8", phasing: "bright", outer: "none", arms: "off", outerDistance: 21 },
});

function sceneSeries(run: Any, name: string): Series[] {
  if (run.invalid) return [pts(`${name}: ${run.invalid}`, [C0], { size: 6 })];
  const sites: Any[] = run.sites;
  const far = (q: Any) => dist(q, C0) >= 22; // viewer.js:1876
  const out: Series[] = [];
  const add = (label: string, ps: Any[], size: number) => {
    if (ps.length) out.push(pts(`${ps.length.toLocaleString("en-US")} ${label}`, ps, { size }));
  };
  if (run.design) {
    add("Crystal A cubes", sites.slice(0, run.centralCount), 3);
    const added = sites.slice(run.centralCount);
    add(
      run.full ? "inner chambers (within 22 m)" : "Temporal Mantle / close-in cubes",
      added.filter((q) => !far(q)),
      3,
    );
    add(run.full ? "outer chambers · Temporal Reflectors" : "Temporal Reflector cubes", added.filter(far), 2);
  } else {
    add("crystal cubes", sites.slice(0, run.centralCount), 3);
    add("outer-crystal cubes", sites.slice(run.centralCount, run.armStart), 3);
    add("crystal-arm cubes", sites.slice(run.armStart), 3);
  }
  const emitters: Any[] = run.emitters
    ? run.emitters.map((e: Any) => e.p)
    : run.frames.flatMap((fr: Any) => run.beam.emitters.map((e: Any) => fr.toWorld(e.p)));
  add(run.emitters ? "mirror-symmetric laser emitters" : "laser emitters", emitters, 2);
  out.push(
    path(
      `${run.frames.length} beam lines · ${name} · core wave energy × ${Number(run.core).toPrecision(6)} one bare beam (${run.solver} solve)`,
      run.frames.flatMap((fr: Any) => [fr.toWorld([0, 0, 0]), C0]),
    ),
  );
  return out;
}
const SCENE_AXES = { x: metres("x", [-18, 66]), y: metres("y", [-42, 42]), z: metres("z", [-42, 42]) };

function clockSeries(m: Any, name: string, logPower: number, tideLog: number): Series[] {
  if (m.invalid) return [{ kind: "hline", label: `${name}: ${m.invalid}`, y: WEAK_LAG, bad: true }];
  const xs = lin(30, 52, 221);
  const P = 10 ** logPower;
  const loss = m.lagPerW * P;
  return [
    line("core clock lag = lagPerW × power", xs, (x) => m.lagPerW * 10 ** x, { sym: "Lam" }),
    line("centre tide = tidePerW × power (s⁻²)", xs, (x) => m.tidePerW * 10 ** x, { dashed: true }),
    { kind: "hline", label: "his weak-field screen: lag 0.05", y: WEAK_LAG, bad: true },
    {
      kind: "points",
      label: `${name} at its own 10^${logPower} W: held core runs ${(1 - loss).toFixed(6)} s/s · tide ${sci(m.tidePerW * P)} s⁻² (limit 10^${tideLog}) · draws ${sci(m.power)} W per unit drive, lag per watt ${sci(m.lagPerW, 4)}`,
      x: [logPower],
      y: [loss],
      size: 7,
    },
  ];
}
const CLOCK_AXES = {
  x: { label: "log₁₀ laser power (W)" },
  y: { label: "lag (fraction of the clock rate) · tide (s⁻²)", scale: "log" as const },
};

// ---- the calm room -----------------------------------------------------------------------------------

const CALM_TITLES = [
  "8 · Stasis Core · the calm 5 m room",
  "9 · Room wall · blocking Temporal Reflector",
  "10 · Load-bearing Temporal Crystal",
  "11 · Stored temporal waves",
  "12 · Outer wall · 50 MHz Temporal Reflector",
  "13 · Temporal Lasers · eight inward drives",
  "14 · Time Stasis Chamber · all parts (best: 0.0086 s/s)",
]; // time_machine.html:151-157
const PART = choice("part", "Component", CALM_TITLES, 6);
/** calmChamber.probes labels (calm-chamber.js:28-35), in his order; the test compares them with his. */
export const CALM_PROBE_LABELS = [
  "Passenger (room centre)",
  "Room wall face (7.28 m)",
  "Inside the crystal (40 m)",
  "Mid crystal (250 m)",
  "Outer wall (1.04 km)",
  "Outside (3 km)",
];
const calmModel = (get: LabGetter, p: Any) => {
  const CC = get<Any>("calmChamber");
  const part = pick(Object.keys(CC.parts), p.part);
  return memo(get, `tkb-calm-${part}`, () => CC.create(part));
};

// ---- toolkit's own reflector scene -------------------------------------------------------------------

const KIT_SPACING = ["3", "4.5", "2"] as const; // #kit-spacing, toolkit.js:240
/** reflectorScene.solve (toolkit.js:243-247): his sites, wave number, tuning and incident plane wave. */
function kitSheet(get: LabGetter, layers: number, tuning: number, d: number) {
  const k = (2 * Math.PI * 50e6) / 299792458; // toolkit.js:233
  const N = 13;
  const sites: number[][] = [];
  for (let l = 0; l < layers; l++)
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++) sites.push([l * d, (i - (N - 1) / 2) * d, (j - (N - 1) / 2) * d]);
  const inc = (q: number[]) => [Math.cos(k * (q[0] as number)), -Math.sin(k * (q[0] as number))];
  return { sites, inc, sol: get<Any>("createTemporalCrystal")().solve(sites, k, tuning, inc) };
}

/** His radii with k − 1 log-spaced radii between each pair (½: every other one of his). */
function between(radii: number[], k: number): number[] {
  if (k < 1) return radii.filter((_, i) => i % 2 === 0 || i === radii.length - 1);
  const n = Math.max(1, Math.round(k));
  return radii.flatMap((r, i) => {
    const next = radii[i + 1];
    if (next == null) return [r];
    return Array.from({ length: n }, (_, j) => (j === 0 ? r : r * (next / r) ** (j / n)));
  });
}

export const CALM_PARTS = [
  "calm-core",
  "calm-wall",
  "calm-crystal",
  "calm-waves",
  "calm-outer",
  "calm-lasers",
  "calm-all",
] as const;
/** His cutaway as a profile; the Component menu picks the part (opening on the whole chamber). */
function calmProfile(part: string, index: number): PlotDef {
  return {
    id: `${part}-profile`,
    title: "Held clocks at every radius, part by part",
    topics: ["time-stasis-chamber", "fill"],
    source: { file: "lab/calm-chamber.js", lines: [42, 62] },
    calls:
      "calmChamber.create(part).rateAt(r, fillAt(t)) over calmChamberData.radii (detail − 1 log-spaced radii added between each pair) and at calmChamber.probes",
    params: [{ ...PART, value: index }, RESOLUTION],
    animate: true,
    axes: {
      x: { label: "radius r", sym: "r", unit: "m", scale: "log" },
      y: { label: "clock rate of a held clock", sym: "nu", unit: "s/s", scale: "log" },
    },
    note: "What his cutaway colours: the rate of a clock held at each radius (his tabulated radii at 1× Resolution; finer adds radii between them), for the part chosen in his Component menu, with his six probe clocks. Only the whole chamber and the lasers fill over time: Play runs his period once in his 9.5 s, and a still is his phase 0, as his Component menu opens it. The dot shells, wave streaks, laser beams and the passenger figure of his picture are drawings.",
    series: (get, p, t) => {
      const M = calmModel(get, p);
      const radii: number[] = get<Any>("calmChamberData").radii;
      const fill: number = M.fillAt(once(t) * M.period);
      const curve = between(radii, p.detail ?? 1);
      return [
        {
          kind: "line",
          sym: "nu",
          label: `${M.name} · ${M.short}${M.part === "calm-all" || M.part === "calm-lasers" ? ` · fill ${Math.round(100 * fill)}%` : ""}`,
          x: curve,
          y: curve.map((r) => M.rateAt(r, fill)),
        },
        ...M.probes.map(
          (q: Any): Series => ({
            kind: "points",
            label: `${q.label} · ${M.rateAt(q.r, fill).toPrecision(4)} s/s`,
            // His profile is flat inside the first tabulated radius, so the room-centre clock is drawn there.
            x: [Math.max(q.r, radii[0] as number)],
            y: [M.rateAt(q.r, fill)],
            size: 6,
          }),
        ),
      ];
    },
  };
}

/** His Level 14 scene, opening on the preset the page (A) or a toolkit step selects. */
function stasisScene(id: string, title: string, key: (typeof PRESET_KEYS)[number]): PlotDef {
  return {
    id,
    title,
    topics: ["eight-lasers", "mantle-and-store"],
    source: { file: "lab/stasis-wave.js", lines: [202, 275] },
    calls:
      "createStasisWave({C, G, TAU}, createEmittedPulse(), createTemporalCrystal(), 600).solve(stasisPresetConfig(base, stasisPresets[preset])).{sites, centralCount, armStart, frames[i].toWorld, emitters, core, solver}",
    params: [{ ...PRESET, value: PRESET_KEYS.indexOf(key) }],
    dims: 3,
    axes: SCENE_AXES,
    note: "His preset structures: the cubes his solver places, the laser emitters, and the beam lines to the core at [24, 0, 0]. Added cubes are split at 22 m from the core as his viewer colours them. The core figure is his solved wave energy at the core over one bare beam's. The sliding rings of the ★ preset are a drawing and are not shown.",
    series: (get, p) =>
      sceneSeries(run14(get, presetConfig(p)), PRESET_NAMES[pick(PRESET_KEYS, p.preset)] as string),
  };
}

/** The held-core analysis of his Level 14 scene, opening on the preset the page (A) or a toolkit step selects. */
function stasisClock(id: string, title: string, key: (typeof PRESET_KEYS)[number], slow = 0): PlotDef {
  return {
    id,
    title,
    topics: ["eight-lasers", "mantle-and-store", "clock-result"],
    source: { file: "lab/stasis-wave.js", lines: [309, 336] },
    calls:
      "createStasisWave(…, 600).analyze(stasisPresetConfig(base, stasisPresets[preset]), {radius: 46, radial: 36}).{lagPerW, tidePerW, power} × 10^(his power slider)",
    params: [{ ...PRESET, value: PRESET_KEYS.indexOf(key) }],
    ...(slow ? { slowSeconds: slow } : {}),
    heavy: true,
    axes: CLOCK_AXES,
    note: "The analysis his page runs in a worker: about 5 s for the 250-cube presets, 10 to 60 s for the Mantle and the reflectors. The lines are his per-watt results across his power slider's range; the dot is the preset's own power, with the sentence his note prints. The rider's ring factor is worked out inline in his viewer and is not shown.",
    series: (get, p) => {
      const s = presetSettings(p);
      return clockSeries(
        analysis(get, presetConfig(p)),
        PRESET_NAMES[pick(PRESET_KEYS, p.preset)] as string,
        s.power,
        s.tide,
      );
    },
  };
}
/** His resonance trace for the same scene. */
function stasisSpectrum(id: string, title: string, key: (typeof PRESET_KEYS)[number], slow = 0): PlotDef {
  return {
    id,
    title,
    topics: ["eight-lasers", "temporal-crystal"],
    source: { file: "lab/stasis-search.js", lines: [37, 59] },
    calls:
      "createStasisWave(…, 600).solve(stasisPresetConfig(base, stasisPresets[preset]), f).core for 25 f over ±1% (the runStasisSpectrum loop)",
    params: [{ ...PRESET, value: PRESET_KEYS.indexOf(key) }],
    ...(slow ? { slowSeconds: slow } : {}),
    heavy: true,
    axes: {
      x: { label: "carrier frequency", sym: "f", unit: "MHz" },
      y: { label: "core wave energy relative to one bare beam", sym: "uE", scale: "log" },
    },
    note: "The 25 re-solves his resonance worker makes: about 2 s for the 250-cube presets, around 10 s for the reflectors.",
    series: (get, p) => {
      const cfg = presetConfig(p);
      return memo(get, `tkb-spectrum-${JSON.stringify(cfg)}`, () => {
        const count = 25;
        const span = 0.01;
        const fs = Array.from(
          { length: count },
          (_, i) => cfg.frequency * (1 - span + (2 * span * i) / (count - 1)),
        );
        const core = fs.map((f) => {
          try {
            return (engine(get).solve(cfg, f).core ?? 0) as number;
          } catch {
            return 0;
          }
        });
        const top = core.indexOf(Math.max(...core));
        const mid = (count - 1) / 2;
        const keep = fs.map((_, i) => i).filter((i) => (core[i] as number) > 0);
        return [
          {
            kind: "line",
            sym: "uE",
            label: `${PRESET_NAMES[pick(PRESET_KEYS, p.preset)]} · peak × ${(core[top] as number).toPrecision(4)} at ${((fs[top] as number) / 1e6).toFixed(3)} MHz`,
            x: keep.map((i) => (fs[i] as number) / 1e6),
            y: keep.map((i) => core[i] as number),
          },
          {
            kind: "line",
            label: `carrier ${((fs[mid] as number) / 1e6).toFixed(2)} MHz · × ${(core[mid] as number).toPrecision(4)}`,
            x: [(fs[mid] as number) / 1e6, (fs[mid] as number) / 1e6],
            y: [Math.min(...keep.map((i) => core[i] as number)), core[top] as number],
          },
        ] as Series[];
      });
    },
  };
}

/** Level 15's wave-solved designs; the Component menu picks one (his page opens on the first). */
const chargeId = (i: number, what: string) =>
  i === 0 ? `l15-charge-${what}` : `l15-${CHARGE_KEYS[i]}-${what}`;
function chargeScene(i: number): PlotDef {
  return {
    id: chargeId(i, "scene"),
    title: "15 · Temporal charge designs · the searched structure",
    topics: ["temporal-charge", "mantle-and-store"],
    source: { file: "lab/designed-structures.js", lines: [16, 43] },
    calls:
      "createStasisWave(…, 600).solve({pattern: 'sc', spacing: 1.4, …, design, lasers: 'mirror', stasis: {set: 'cube8', phasing: 'bright', …}}).{sites, emitters, frames, core, solver}",
    params: [{ ...DESIGN, value: i }],
    dims: 3,
    axes: SCENE_AXES,
    note: "Every chamber of his complete Level 15 designs (createDesignedStructures().sites: all 48 mirror images of each listed chamber, each with its own tuning) and the mirror-symmetric laser emitters, split at 22 m from the core as his viewer colours them.",
    series: (get, p) => {
      const name = pick(CHARGE_KEYS, p.design);
      return sceneSeries(run14(get, chargeConfig(name)), engine(get).designs[name].label);
    },
  };
}
function chargeClock(i: number): PlotDef {
  return {
    id: chargeId(i, "clock"),
    title: "15 · Temporal charge designs · the held core clock against laser power",
    topics: ["temporal-charge", "clock-result"],
    source: { file: "lab/stasis-wave.js", lines: [309, 336] },
    calls:
      "createStasisWave(…, 600).analyze({…, design, lasers: 'mirror', …}, {radius: 46, radial: 36}).{lagPerW, tidePerW, power}; designs[design].power; with his Wave solve at its page default (search), designs[design].study.ratio × CHARGE_FLAT_LAG_PER_W",
    params: [{ ...DESIGN, value: i }],
    heavy: true,
    slowSeconds: i === 0 ? 20 : 90,
    his: ["CHARGE_FLAT_LAG_PER_W"],
    axes: CLOCK_AXES,
    note: "His analysis of each design (about 20 s for the 36-chamber crystal, a minute or more for the two 5,000-chamber designs). The dot is the power his menu sets (the design's own power, rounded as his slider rounds it). A design his search tuned in its own gravity (the retuned + shifted chamber) opens on his Wave solve default, gravity at 1/1000 of full strength: his prepareStasis rescales the flat-space result by design.study.ratio × CHARGE_FLAT_LAG_PER_W / lagPerW (viewer.js:1557-1560), with his constant read from his viewer.",
    series: (get, p) => {
      const name = pick(CHARGE_KEYS, p.design);
      const d = engine(get).designs[name];
      const raw = analysis(get, chargeConfig(name));
      // viewer.js:1557-1560, Wave solve = 'search' (his page default, time_machine.html:160).
      const f =
        d.study && !raw.invalid && raw.lagPerW > 0
          ? (d.study.ratio * get<number>("his:CHARGE_FLAT_LAG_PER_W")) / raw.lagPerW
          : 1;
      const m = f === 1 ? raw : { ...raw, lagPerW: raw.lagPerW * f, tidePerW: raw.tidePerW * f };
      // applyChargeGeometry (clock-rate-experiments.js:33): his power slider is set to log₁₀ of the design's power, two decimals.
      return clockSeries(
        m,
        `${d.label}${f === 1 ? "" : " · Wave solve: Gravity at 1/1000 of full strength (search result)"}`,
        Number(Math.log10(d.power).toFixed(2)),
        15,
      );
    },
  };
}

function crossSection(
  id: string,
  title: string,
  topics: string[],
  geometry: number,
  timing: number,
): PlotDef {
  return {
    id,
    title,
    topics,
    source: { file: "lab/emitted-pulse.js", lines: [93, 111] },
    calls: `sustainedBeam(${BEAM_CALL}).cross.at(i, j).db`,
    params: beamParams(geometry, timing),
    his: ["sustainedBeam|beamRunState"],
    axes: { x: metres("y"), y: metres("z") },
    note: "His cross-section plane at the focus (viewer.js:1124), every half metre: |ψ|² in decibels against the focus on his −30 to +3 dB scale, with his −3 dB outline.",
    series: (get, p) =>
      slot(get, `cross-${id}`, beamKey(p), () => {
        const m = beamModel(get, p);
        const grid = hisPlane(hisBeam(get, m).cross, -12, -12, 0.5);
        return [
          {
            kind: "heatmap",
            sym: "psi",
            label: `beam intensity vs focus (dB) at x = ${m.focus[0]} m · ${m.emitters.length} emitters · focus amplitude ${m.steady(m.focus).toPrecision(5)}`,
            ...grid,
            range: [-30, 3],
            contours: [-3],
            colormap: "inferno",
          },
        ] as Series[];
      }),
  };
}

/** His Level 15 part 1 configuration (viewer.js:124): the Level 1 chamber with the sync pattern. */
const chargeChamber = (get: LabGetter): Any =>
  memo(get, "tkb-charge-chamber", () => ({ ...lab(get).configuration(1, 0, false, "all"), pattern: "sync" }));
/**
 * His view's clock (readState, frameState; viewer.js:159-161, 624-626, 2671): phase runs 0 → 1 in 9.5 s
 * and time = phase · period, where period is the 5 s cycle or four magnet spins (2 s), the shorter.
 */
export const chamberTime = (get: LabGetter, t: number) => {
  const cfg = chargeChamber(get);
  const period = Math.min(cfg.period, 4 / get<Any>("temporalSources").defaultSpin(cfg));
  return ((Math.max(0, t) / 9.5) % 1) * period;
};
/** His body tones and trail colours (viewer.js:913, 924). */
const TONE = { core: "#ffe5b2", body: "#ded3b9", magnet: "#bcecff" };
const TRAIL = { body: "#e2c48c", magnet: "#67bbec" };

export const defs: PlotDef[] = [
  {
    id: "l15-chamber-scene",
    title: "The base chamber breathing: trails, springs and breath rings",
    topics: ["breathing-chamber", "temporal-charge"],
    source: { file: "lab/model.js", lines: [43, 70] },
    calls:
      "cfg = {...fieldLab.configuration(1, 0, false, 'all'), pattern: 'sync'}; fieldLab.chamberLocal(time, fieldLab.research.s, 'sync') at time = phase · min(cfg.period, 4 / temporalSources.defaultSpin(cfg)); trails fieldLab.snapshot(cfg, phase − 0.45 s · (1 − i/steps), true) for 144·detail steps (his 36 among them); envelope fieldLab.chamberFrame(time, cfg.scale) at 72·detail points; springs and breath rings his paintChargeChamber(list, f)",
    params: [RESOLUTION],
    his: ["paintChargeChamber"],
    dims: 3,
    animate: true,
    axes: { x: metres("x", [-3.2, 3.2]), y: metres("y", [-3.2, 3.2]), z: metres("z", [-3.2, 3.2]) },
    note: "The ten solids of his Level 1 chamber with the three sphere pairs breathing in step, as Level 15's first part sets it (viewer.js:123). Play runs his view's loop: one 2 s window of chamber time (his period, the shorter of the 5 s chamber cycle and four magnet spins) every 9.5 s. Trails are his Level 1 trails, the last 0.45 s of motion (viewer.js:906-913); the three dashed circles are his clearance envelope turning with the chamber; the coil springs and the two expanding breath rings are his paintChargeChamber, drawn at his view's scale. Dot sizes are not to scale.",
    series: (get, p, t) => {
      const L = lab(get);
      const cfg = chargeChamber(get);
      const period = Math.min(cfg.period, 4 / get<Any>("temporalSources").defaultSpin(cfg));
      const time = chamberTime(get, t);
      const parts: Any[] = L.chamberLocal(time, L.research.s, "sync");
      const of = (type: string) => parts.filter((q) => q.type === type);
      const reach = Math.hypot(...(of("body")[0].p as number[]));
      const phase = (((time / cfg.period) % 1) + 1) % 1;
      // His trails (viewer.js:907-913): snapshots over the last 0.45 s; his 36 steps at Level 1 are every
      // fourth of these 144, so the trail bends smoothly through his points.
      const steps = detailed(p, 145) - 1;
      const span = 0.45 / cfg.period;
      const frames = Array.from(
        { length: steps + 1 },
        (_, i) => L.snapshot(cfg, phase - span * (1 - i / steps), true).bodies as Any[],
      );
      const trail = (type: string): Any[] =>
        (frames[0] as Any[]).flatMap((b, i) =>
          b.type === type ? [...frames.map((fr) => fr[i].p), [Number.NaN, Number.NaN, Number.NaN]] : [],
        );
      // His clearance envelope (viewer.js:915-921), turning with the chamber.
      const Q = L.chamberFrame(phase * cfg.period, cfg.scale);
      const m = detailed(p, 73) - 1;
      const envelope: Any[] = (
        [
          [
            [1, 0, 0],
            [0, 1, 0],
          ],
          [
            [0, 1, 0],
            [0, 0, 1],
          ],
          [
            [0, 0, 1],
            [1, 0, 0],
          ],
        ] as number[][][]
      ).flatMap(([a, b]) => {
        const u = Q(a);
        const v = Q(b);
        return [
          ...Array.from({ length: m + 1 }, (_, i) => {
            const c = Math.cos((TAU * i) / m);
            const d = Math.sin((TAU * i) / m);
            return [0, 1, 2].map((k) => cfg.envelope * (c * u[k] + d * v[k]));
          }),
          [Number.NaN, Number.NaN, Number.NaN],
        ];
      });
      // His Level 15 overlay (viewer.js:2223-2244) on a list that records his segments.
      const springs: Any[] = [];
      const rings: Any[] = [];
      const side = 1.06 * Math.max(cfg.extent, Math.min(1.35 * cfg.extent, cfg.near));
      get<(list: Any, f: Any) => void>("his:paintChargeChamber")(
        {
          seg: (a: Any, b: Any, rgb: number[]) =>
            (rgb[0] === 145 ? springs : rings).push(a, b, [Number.NaN, Number.NaN, Number.NaN]),
          custom: () => {},
        },
        { bodies: { bodies: parts }, project: (q: Any) => q, gravityPhase: phase, side },
      );
      return [
        pts(
          `${of("body").length} mass spheres · ${reach.toFixed(3)} m from the centre · chamber time ${time.toFixed(3)} s of his ${period} s window`,
          of("body").map((q) => q.p),
          { size: 7, color: TONE.body },
        ),
        pts(
          `${of("magnet").length} Orbit Magnets`,
          of("magnet").map((q) => q.p),
          { size: 4, color: TONE.magnet },
        ),
        pts(
          "Core Magnet",
          of("core").map((q) => q.p),
          { size: 4, color: TONE.core },
        ),
        path("Sphere trails, last 0.45 s", trail("body"), { color: TRAIL.body }),
        path("Orbit Magnet trails, last 0.45 s", trail("magnet"), { color: TRAIL.magnet }),
        path(`Clearance envelope, radius ${cfg.envelope.toFixed(3)} m`, envelope, {
          color: "#96b6ce",
          dashed: true,
        }),
        path("Core Magnet volume spring to each sphere", springs, { color: "#91dcff" }),
        path("Breath rings (drawn to the scene's scale)", rings, { color: "#78c8ff" }),
      ];
    },
  },
  icosaScene(
    "l12-icosahedron-scene",
    "Chamber icosahedron · 12 chambers, gravitational near field",
    ["hyper-time-cube"],
    {},
    "",
  ),
  icosaMap(
    "l12-icosahedron-lag-map",
    "Chamber icosahedron · clock-lag change with the drive on",
    ["hyper-time-cube"],
    {},
    "",
  ),
  icosaScene(
    "l15-hyper-scene",
    "The Hyper Time Cube sliding in step",
    ["hyper-time-cube", "temporal-charge"],
    HYPER,
    HYPER_TEXT,
  ),
  icosaMap(
    "l15-hyper-lag-map",
    "The Hyper Time Cube: field of the moving masses",
    ["hyper-time-cube", "temporal-charge"],
    HYPER,
    HYPER_TEXT,
  ),
  {
    id: "l12-near-trace",
    title: "Chamber beam clock-rate trace",
    topics: ["hyper-time-cube"],
    source: { file: "lab/chamber-beam.js", lines: [44, 60] },
    calls: `${icosaCalls("", "sample(probes[i].p, true)")} at 960·detail + 1 times in his window (his 120 steps among them); emittedPulse.timeline(periodSeconds, count, probes).read(i, time).lag`,
    params: [...ICOSA_PARAMS, RESOLUTION],
    animate: true,
    his: ["sci", "beamTime|beamView"],
    axes: {
      x: { label: "time in his 50 s run", sym: "t", unit: "s" },
      y: { label: "drive on − drive off clock rate", sym: "Lam" },
    },
    note: "His wave-trace window (viewer.js:2312-2322): min(5, 3/f) seconds around the cursor, sampled eight times as finely as his 120 steps (his steps among them): his 120 steps alias the clocks' fast swing, about 140 turning points in the 5 s window. The samples sit on a grid fixed in time, so the trace scrolls instead of re-solving. The accumulated lag is his timeline's trapezoid sum over the run, built with his own step count (viewer.js:2555-2556).",
    series: (get, p, t) => {
      const sel = beamSel(get, p, {});
      const S = study(get);
      const period: number = S.periodSeconds;
      const time = beamTime(get, sel, t);
      const span = Math.min(5, 3 / sel.selected.frequencyHz);
      const start = Math.max(0, Math.min(time - span / 2, period - span));
      const n = detailed(p, 961);
      const sample = (u: number): number[] => {
        const g = beamFrame(get, sel, u);
        return g.probes.map((q: Any) => g.sample(q.p, true) ?? 0);
      };
      const key = [sel.lengthScale, sel.control, sel.channel, sel.selected.frequencyHz].join("/");
      // His window's steps, on a grid fixed in time so a playing window only solves the steps it gains.
      const step = span / (n - 1);
      const k0 = Math.floor(start / step + 1e-9);
      const ts = Array.from({ length: n }, (_, i) => (k0 + i) * step);
      const cache = slot(get, "near-rows", `${key}/${step}`, () => new Map<number, number[]>());
      const rows = ts.map((u, i) => {
        const hit = cache.get(k0 + i);
        if (hit) return hit;
        const r = sample(u);
        cache.set(k0 + i, r);
        return r;
      });
      if (cache.size > 8 * n) for (const k of [...cache.keys()]) if (k < k0 || k >= k0 + n) cache.delete(k);
      const tl = slot(get, "near-timeline", key, () => {
        const count = Math.ceil(period * Math.max(48, 16 * sel.selected.frequencyHz));
        const tlm = get<Any>("emittedPulse").timeline(period, count, [{}, {}]);
        tlm.advance(sample, count + 1);
        return tlm;
      });
      const now = sample(time);
      const names = ["Inside clock", "Outside clock"];
      const max = Math.max(...rows.flat().map(Math.abs));
      const when = get<(v: Any) => (s: number) => string>("his:beamTime|beamView")({ beamView: {} });
      const hisSci = get<(v: number) => string>("his:sci");
      return [
        ...names.map(
          (name, i): Series => ({
            kind: "line",
            sym: i === 0 ? "Lam" : undefined,
            label: `${name} · now ${sci(now[i] as number)} · accumulated ${sci(tl.read(i, time)?.lag ?? 0)} s`,
            x: ts,
            y: rows.map((r) => r[i] as number),
          }),
        ),
        {
          kind: "line",
          label: `cursor · ${time.toFixed(2)} s · Instantaneous fractional lag · shared scale ± ${hisSci(max || 1)} · ${when(start)} to ${when(start + span)}`,
          x: [time, time],
          y: [-max, max],
          dashed: true,
        },
        { kind: "hline", label: "drive off", y: 0 },
      ];
    },
  },
  {
    id: "l12-frequency-sweep",
    title: "Level 12 chamber beam frequency sweep",
    topics: ["hyper-time-cube", "breathing-chamber"],
    source: { file: "lab/clock-rate-sweep-data.js" },
    calls:
      "clockRateSweepData.readings | .without016HzRocking (rocking) → row[probe].extraLagPerHour, .phaseReversedExtraLagPerHour; selected row = readings[frequency]",
    params: [
      choice("probe", "Clock", LABELS["beam-probe"], 0),
      choice("rocking", "Array rocking", LABELS["beam-rocking"], 0),
      choice("frequency", "Frequency", SWEEP_LABELS, 15),
    ],
    axes: {
      x: { label: "drive frequency", sym: "f", unit: "Hz", scale: "log" },
      y: { label: "signed extra lag", sym: "Lam", unit: "s per hour" },
    },
    note: "His precomputed research-array sweep, as his Experiments tab charts it: both drive phases for the selected clock, with the selected frequency marked.",
    series: (get, p) => {
      const S = study(get);
      const sel = beamSel(get, { ...p, array: 0 }, {});
      const rows: Any[] = sel.control ? S.without016HzRocking : S.readings;
      const key = pick(OPTIONS["beam-probe"], p.probe);
      const row = sel.selected[key];
      const x = rows.map((r) => r.frequencyHz);
      const hz: number = sel.selected.frequencyHz;
      const largest = Math.max(
        ...rows.flatMap((r) => [
          Math.abs(r[key].extraLagPerHour),
          Math.abs(r[key].phaseReversedExtraLagPerHour),
        ]),
      );
      return [
        {
          kind: "points",
          sym: "Lam",
          label: `Original phase · ${sci(row.extraLagPerHour)} s/h at ${hz} Hz`,
          x,
          y: rows.map((r) => r[key].extraLagPerHour),
          size: 4,
        },
        {
          kind: "points",
          label: `Reversed phase · ${sci(row.phaseReversedExtraLagPerHour)} s/h at ${hz} Hz (${sci(row.phaseReversedExtraLagPerHour / 3600)} of the rate vs drive off)`,
          x,
          y: rows.map((r) => r[key].phaseReversedExtraLagPerHour),
          size: 4,
        },
        {
          kind: "points",
          label: `selected: ${hz} Hz · swing at the drive frequency ${sci(row.amplitudeAtDriveFrequency)} s/h`,
          x: [hz, hz],
          y: [row.extraLagPerHour, row.phaseReversedExtraLagPerHour],
          size: 8,
        },
        { kind: "hline", label: "no change", y: 0 },
        // drawSweep (clock-rate-experiments.js:233, :240): lines at ± the largest reading of both phases.
        { kind: "hline", label: `± the largest reading, ${sci(largest)} s/h`, y: largest },
        { kind: "hline", label: "− the largest reading", y: -largest },
      ];
    },
  },
  sustained("l12-beam-sustained", "Sustained beam (continuous firing)", ["temporal-laser"], 0, 0),
  crossSection(
    "l12-beam-cross-section",
    "Sustained beam · cross-section through the focus",
    ["temporal-laser"],
    0,
    0,
  ),
  sustained("l15-laser-beam", "The Temporal Laser's steady beam along its axis", ["temporal-laser"], 4, 0),
  crossSection(
    "l15-laser-cross-section",
    "The Temporal Laser's steady beam across the focus",
    ["temporal-laser"],
    4,
    0,
  ),
  pulseCloud("l12-beam-pulse", "Pulse in motion", ["temporal-laser"], 0, 0),
  pulseCloud(
    "l15-emitter-pulse",
    "One emitter's burst in 3D, at five clocks",
    ["hyper-time-cube", "temporal-charge"],
    3,
    1,
  ),
  {
    id: "l12-pulse-trace",
    title: "One pulse at five clocks",
    topics: ["temporal-laser"],
    source: { file: "lab/emitted-pulse.js", lines: [52, 149] },
    calls: `m = ${BEAM_CALL}; m.lag(m.at(probe.p).sample(t)) at 256·detail + 1 times over the period; accumulated = m.at(probe.p).integral(t) + emittedPulse.timeline(m.period, 1536, m.probes) of m.nonlinearLag(…).read(i, t).lag`,
    params: [...beamParams(0, 0), RESOLUTION],
    animate: true,
    his: ["sci"],
    axes: {
      x: { label: "time since firing", sym: "t", unit: "ns" },
      y: { label: "instantaneous fractional lag", sym: "Lam" },
    },
    note: "His five receiver clocks over one period (256 steps at 1× Resolution), with his own timeline (viewer.js:2555-2569). The focus/off-axis figure is the squared ratio of the two peak envelopes his timeline loop collects. The accumulated lag is what his clock cards print: his exact integral of the linear part plus his timeline of the non-linear excess (square-root coupling). Play runs the period once in his 9.5 s; a still is his phase 0.",
    series: (get, p, t) => {
      const m = beamModel(get, p);
      const s = slot(get, "pulse-trace", `${beamKey(p)}/${p.detail}`, () => {
        const paths: Any[] = m.probes.map((q: Any) => m.at(q.p));
        const count = 1536;
        const tl = get<Any>("emittedPulse").timeline(m.period, count, m.probes);
        let focusPeak = 0;
        let offPeak = 0;
        tl.advance((u: number) => {
          focusPeak = Math.max(focusPeak, paths[1].sample(u, true));
          offPeak = Math.max(offPeak, paths[2].sample(u, true));
          return paths.map((a) => m.lag(a.sample(u)));
        }, count + 1);
        // viewer.js:2566-2568: his cards' integratedLag.
        const excess = get<Any>("emittedPulse").timeline(m.period, count, m.probes);
        if (m.coupling === "square")
          excess.advance((u: number) => paths.map((a) => m.nonlinearLag(a.sample(u))), count + 1);
        const integrated = (i: number, u: number): number =>
          paths[i].integral(u) + (excess.read(i, u)?.lag ?? 0);
        const ts = lin(0, m.period, detailed(p, 257));
        const ys = paths.map((a) => ts.map((u) => m.lag(a.sample(u)) as number));
        return {
          paths,
          integrated,
          contrast: (focusPeak / offPeak) ** 2,
          ts,
          ys,
          max: Math.max(...ys.flat().map(Math.abs)),
        };
      });
      const now = once(t) * m.period;
      return [
        ...m.probes.map(
          (q: Any, i: number): Series => ({
            kind: "line",
            label: `${q.label} · now ${sci(m.lag(s.paths[i].sample(now)), 2)} · accumulated ${sci(s.integrated(i, now), 2)} s${i === 1 ? ` · peak |ψ|² ${s.contrast.toPrecision(3)}× the off-axis clock's` : ""}`,
            x: s.ts.map((u) => u * 1e9),
            y: s.ys[i] as number[],
          }),
        ),
        {
          kind: "line",
          label: `cursor · ${(now * 1e9).toFixed(0)} ns · Instantaneous fractional lag · shared scale ± ${get<(v: number) => string>("his:sci")(s.max || 1)}`,
          x: [now * 1e9, now * 1e9],
          y: [-s.max, s.max],
          dashed: true,
        },
        { kind: "hline", label: "zero lag", y: 0 },
      ];
    },
  },
  {
    id: "l13-crystal-map",
    title: "The crystal's wave map and core clock",
    topics: ["temporal-crystal"],
    source: { file: "lab/temporal-crystal.js", lines: [56, 120] },
    calls: `temporalCrystal.solve(temporalCrystal.build(${L13_ARGS}.field(p); crystalMap({run, crystal}).axial.at(i, j).db; beam.steadyLag(|field(probe)|); temporalCrystal.braggSpacing(pattern, c/frequency)`,
    params: L13_PARAMS,
    his: ["crystalMap", "rounded", "distanceText", "sci", "lag", "fractionText"],
    axes: { x: metres("x (beam axis)"), y: metres("y") },
    note: "The calls of crystalSolve in his viewer (viewer.js:1268-1277) with his Level 13 controls. The map is his own crystalMap (viewer.js:1321-1335) run as he wrote it: |ψ|² of his solved field in decibels against |ψ|² of his bare beam at the core, on his axial plane every 0.5 m, and his colour scale (−25 dB to the larger of +6 dB and the brightest cell inside the crystal, viewer.js:1348-1349), with his 0 dB and +10 dB outlines. Sites within half a spacing of the plane are drawn. More than 900 scatterers are not solved, as on his page.",
    series: (get, p) => {
      const c = crystal13(p);
      return slot(get, "l13-map", JSON.stringify(c), () => {
        const r = crystalSolve(get, c);
        const slice = r.sites.filter((q) => Math.abs(q[2]) < c.spacing / 2);
        const sitePts = pts2(
          `${r.sites.length} sites (${slice.length} near the plane) · Bragg spacing ${fmt(get).distanceText(
            get<Any>("temporalCrystal").braggSpacing(c.pattern, lab(get).C / c.frequency),
          )}`,
          slice,
          { size: 3 },
        );
        const emitters = pts2(
          `${r.beam.emitters.length} emitters`,
          r.beam.emitters.map((e: Any) => e.p),
          { size: 2 },
        );
        if (r.tooMany)
          return [
            pts2(`${r.sites.length} scatterers: too many to solve here (limit 900)`, [C0], { size: 6 }),
            sitePts,
            emitters,
          ];
        const reach = c.radius + 3;
        const grid = hisPlane(
          get<(s: Any) => Any>("his:crystalMap")({ run: r, crystal: c }).axial,
          -6,
          -reach - 2,
          0.5,
        );
        // viewer.js:1348: top = max(6, the brightest cell within the crystal radius of the core).
        let top = 6;
        for (let j = 0; j < grid.ny; j++)
          for (let i = 0; i < grid.nx; i++) {
            const db = grid.v[j * grid.nx + i] as number;
            const x = grid.x[0] + 0.5 * i;
            const y = grid.y[0] + 0.5 * j;
            if (Number.isFinite(db) && Math.hypot(x - 24, y) < c.radius) top = Math.max(top, db);
          }
        const bare = r.beam.steadyLag(r.beam.steady(C0));
        return [
          {
            kind: "heatmap",
            sym: "psi",
            label: `intensity vs beam alone at the core (dB) · Core intensity × ${fmt(get).rounded(r.core)} → the core clock ${c.coupling === "linear" ? "still averages zero lag under the linear coupling" : `loses ${fmt(get).lag(3600 * (r.beam.steadyLag(mag(r.solution.field(C0))) as number))}`} (beam alone: ${fmt(get).lag(3600 * bare)})`,
            ...grid,
            range: [-25, top],
            contours: [0, 10],
            colormap: "inferno",
          },
          sitePts,
          emitters,
          ...CRYSTAL_PROBES.map((q) => {
            const f = r.solution.field(q.p);
            return pts2(
              `${q.label} · ${f ? `|ψ| ${mag(f).toPrecision(5)} · ${get<(v: number) => string>("his:fractionText")(r.beam.steadyLag(mag(f)))}` : "inside a site"}`,
              [q.p],
              { size: 6 },
            );
          }),
        ] as Series[];
      });
    },
  },
  {
    id: "l13-crystal-spectrum",
    title: "Temporal crystal: core build-up by frequency",
    topics: ["temporal-crystal"],
    source: { file: "lab/temporal-crystal.js", lines: [56, 120] },
    calls: `|temporalCrystal.solve(temporalCrystal.build(${L13_ARGS}.field(p)|² / |beam.steadyWave(p)|² at the core and at [44, 0, 0], 49 frequencies over ±18%`,
    params: L13_PARAMS,
    heavy: true,
    his: ["crystalQuality", "rounded"],
    axes: {
      x: { label: "beam frequency", sym: "f", unit: "MHz" },
      y: { label: "intensity vs beam alone", sym: "psi", scale: "log" },
    },
    note: "The sweep his page fills in a few solves at a time (viewer.js:1296-1308): 49 exact solves, about a second. Values under ×0.01 are drawn at 0.01, where his axis stops (viewer.js:1411). The Q sentence is his crystalQuality (viewer.js:1311-1320) run as he wrote it on the same 49 solves, printed as his note prints it (viewer.js:1401).",
    series: (get, p) => {
      const c = crystal13(p);
      return slot(get, "l13-spectrum", JSON.stringify(c), () => {
        const span = 0.18;
        const count = 49;
        const fs: number[] = [];
        const hz: number[] = [];
        const core: number[] = [];
        const past: number[] = [];
        for (let i = 0; i < count; i++) {
          const f = c.frequency * (1 - span + (2 * span * i) / (count - 1));
          const r = crystalSolve(get, c, f);
          if (r.tooMany)
            return [
              {
                kind: "hline",
                label: `${r.sites.length} scatterers: too many to solve here (limit 900)`,
                y: 1,
              },
            ];
          fs.push(f / 1e6);
          hz.push(f);
          core.push(r.core);
          past.push((r.I([44, 0, 0]) as number) / (r.I0([44, 0, 0]) as number));
        }
        const F = fmt(get);
        const q = get<(s: Any[], f0: number) => Any>("his:crystalQuality")(
          hz.map((f, i) => ({ f, core: core[i], past: past[i] })),
          c.frequency,
        );
        const quality = q
          ? `Core resonance at ${F.rounded(q.f / 1e6)} MHz with Q ≈ ${F.rounded(q.q)}: it takes about ${F.rounded(q.q / lab(get).TAU)} cycles to fill.`
          : "no core resonance with Q (his crystalQuality returns none)";
        const mid = (count - 1) / 2;
        const floor = (v: number) => Math.max(1e-2, v); // viewer.js:1411
        return [
          {
            kind: "line",
            sym: "psi",
            label: `Core intensity vs beam alone · × ${(core[mid] as number).toPrecision(4)} at ${fs[mid]} MHz`,
            x: fs,
            y: core.map(floor),
          },
          {
            kind: "line",
            label: `Past the crystal (transmission) · × ${(past[mid] as number).toPrecision(3)} at ${fs[mid]} MHz`,
            x: fs,
            y: past.map(floor),
            dashed: true,
          },
          {
            kind: "line",
            label: `the selected beam frequency · ${quality}`,
            x: [fs[mid], fs[mid]],
            y: [floor(Math.min(...core, ...past)), Math.max(...core, ...past)],
          },
        ] as Series[];
      });
    },
  },
  {
    id: "l13-crystal-optimize",
    title: "Find the best spacing and core",
    topics: ["temporal-crystal"],
    source: { file: "lab/temporal-crystal.js", lines: [51, 120] },
    calls: `temporalCrystal.braggSpacing(pattern, c/frequency); crystalSolve over spacing = 0.82…1.25 × Bragg and hollow core = {.45, .55, .62, .7, .8, .92} × Bragg, then 25 finer tries around the best: temporalCrystal.solve(temporalCrystal.build({pattern, spacing, radius, cavity, unit, …}), 2π·frequency/c, scatteringStrength(strength), emittedPulse.model({geometry, frequency, coupling, cancel}).steadyWave) core ratio`,
    params: L13_PARAMS.filter((q) => q.id !== "spacing" && q.id !== "cavity"),
    his: ["rounded", "distanceText", "sci", "lag"],
    heavy: true,
    axes: { x: metres("spacing"), y: metres("hollow core") },
    note: "The search behind his button (viewer.js:1426-1452), run in one go: his 132 layouts and 25 finer tries around the best, each one exact solve (several seconds). Each try is a dot at its own spacing and hollow core, coloured by log₁₀ of the core intensity ratio; the best one is labelled with his sentence. The Bragg button writes the Bragg spacing, given in the label.",
    series: (get, p) => {
      const base = crystal13({ ...p, spacing: 3, cavity: 0 });
      return slot(get, "l13-optimize", JSON.stringify(base), () => {
        const bragg: number = get<Any>("temporalCrystal").braggSpacing(
          base.pattern,
          lab(get).C / base.frequency,
        );
        // His tries, in his order (viewer.js:1433-1442).
        const tries: [number, number][] = [];
        for (let a = bragg * 0.82; a <= bragg * 1.25; a += bragg * 0.02)
          for (const f of [0.45, 0.55, 0.62, 0.7, 0.8, 0.92]) tries.push([a, f * bragg]);
        const coarse = tries.length;
        let best: { a: number; cav: number; core: number } | null = null;
        const cores: number[] = [];
        for (let i = 0; i < tries.length; i++) {
          const [a, cav] = tries[i] as [number, number];
          const r = crystalSolve(get, base, base.frequency, a, cav);
          if (!r.tooMany && (!best || r.core > best.core)) best = { a, cav, core: r.core };
          cores.push(r.tooMany ? Number.NaN : r.core);
          if (i === coarse - 1 && best) {
            const b = best as { a: number; cav: number };
            for (const da of [-0.012, -0.006, 0, 0.006, 0.012])
              for (const dc of [-0.08, -0.04, 0, 0.04, 0.08]) tries.push([b.a * (1 + da), b.cav * (1 + dc)]);
          }
        }
        const fin = best as { a: number; cav: number; core: number } | null;
        const keep = tries.map((_, i) => i).filter((i) => Number.isFinite(cores[i]));
        const dots = (label: string, idx: number[], size: number): Series => ({
          kind: "points",
          label,
          x: idx.map((i) => (tries[i] as number[])[0] as number),
          y: idx.map((i) => (tries[i] as number[])[1] as number),
          c: idx.map((i) => Math.log10(cores[i] as number)),
          colormap: "inferno",
          size,
        });
        return [
          dots(
            `log₁₀ core intensity vs beam alone · ${coarse} layouts · Bragg spacing ${fmt(get).distanceText(bragg)}`,
            keep.filter((i) => i < coarse),
            6,
          ),
          dots(
            `${tries.length - coarse} finer tries around the best`,
            keep.filter((i) => i >= coarse),
            3,
          ),
          ...(fin
            ? [
                pts2(
                  `Best: spacing ${fin.a.toFixed(2)} m, core ${fin.cav.toFixed(2)} m → core intensity × ${fmt(get).rounded(fin.core)}.`,
                  [[fin.a, fin.cav]],
                  { size: 10 },
                ),
              ]
            : []),
        ] as Series[];
      });
    },
  },
  stasisScene("l14-stasis-scene", "14 · Time stasis chamber · Beam-fed crystal", "A"),
  stasisClock("l14-stasis-clock", "14 · Time stasis chamber · the held core clock against laser power", "A"),
  stasisSpectrum("l14-stasis-spectrum", "Crystal resonance", "A"),
  {
    id: "l14-stasis-ranking",
    title: "Compare tested chamber designs",
    topics: ["eight-lasers", "mantle-and-store"],
    source: { file: "lab/stasis-wave.js", lines: [309, 336] },
    calls:
      "createStasisWave(…, 600).analyze(config, {radius: 46, radial: 36}).lagPerW × 10^power × 3600 for each of his stasisCandidates",
    params: [{ id: "power", label: "laser power budget, log₁₀ W", min: 30, max: 52, step: 0.1, value: 47 }],
    heavy: true,
    slowSeconds: 240,
    axes: {
      x: { label: "rank by clock lag per watt" },
      y: { label: "lag per hour at the budget", sym: "Lam", unit: "s per hour", scale: "log" },
    },
    note: 'His "Find best under limits" search: one full analysis per tested design (22 of them, several minutes on one thread; his page spreads them over workers). Designs above the line are outside his weak-field screen at this budget.',
    series: (get, p) => {
      const P = 10 ** p.power;
      const rows = stasisCandidates(STASIS_BASE)
        .map(([label, cfg]) => ({ label, m: analysis(get, cfg) }))
        .filter((r) => !r.m.invalid)
        .sort((a, b) => b.m.lagPerW - a.m.lagPerW);
      return [
        ...rows.map(
          (r, i): Series => ({
            kind: "points",
            label: `${i + 1} · ${r.label} · ${sci(3600 * r.m.lagPerW * P)} s/h · centre tide ${sci(r.m.tidePerW * P)} s⁻²`,
            x: [i + 1],
            y: [3600 * r.m.lagPerW * P],
            size: 6,
          }),
        ),
        {
          kind: "hline",
          label: "his weak-field screen: lag 0.05 (180 s per hour)",
          y: 3600 * WEAK_LAG,
          bad: true,
        },
      ];
    },
  },
  {
    id: "l14-shells",
    title: "Concentric shells · exact GR",
    topics: ["time-stasis-chamber", "load-bearing-crystal"],
    source: { file: "lab/stasis-shells.js", lines: [46, 100] },
    calls:
      "stasisShells.create(preset, innerRadius, fieldLab.C, fieldLab.G).frame(phase).rateAt(r), .radii, .mean, .range",
    params: [
      choice("preset", "Shell arrangement", LABELS["stasis-shell-preset"], 0),
      { id: "innerRadius", sym: "r", label: "inner radius (m)", min: 1, max: 10000, step: 1, value: 1 },
    ],
    animate: true,
    axes: {
      x: { label: "radius r", sym: "r", unit: "m", scale: "log" },
      y: { label: "clock rate", sym: "nu", unit: "s/s", scale: "log" },
    },
    his: ["rounded", "distanceText", "duration"],
    note: "The clock rate of a held clock at each radius, in place of his sphere outlines: each step is one shell. Dots sit just inside each shell (the rate his view colours it with). Only the breathing arrangement moves; Play runs one cycle once in his 9.5 s, a still is his phase 0. The labels are his note (viewer.js:2009-2021) in his formats, mass in solar masses (levelEight.SUN).",
    series: (get, p, t) => {
      const L = lab(get);
      const F = fmt(get);
      const duration = get<(s: number) => string>("his:duration");
      const name = pick(OPTIONS["stasis-shell-preset"], p.preset);
      const m = slot(get, "shells", `${name}/${p.innerRadius}`, () =>
        get<Any>("stasisShells").create(name, Math.max(1, Math.min(10000, p.innerRadius)), L.C, L.G),
      );
      const phase = once(t);
      const fr = m.frame(phase);
      // His stability sentence (viewer.js:2009-2013), chosen from his model's own fields.
      const stability = m.breathing
        ? "The exterior shell follows a prescribed radial motion."
        : m.curvature < 0
          ? "Radially unstable equilibrium. A displacement grows under the radiation-only equation of state."
          : m.radiationFraction
            ? `Trapped radiation accounts for 70% of each shell’s surface energy. The assumed support has peak tension ${F.rounded(m.supportTension)} times its own surface energy and passes the local radial check.`
            : "The assumed shell material passed the local radial stability screen.";
      const radii: number[] = m.radii.map((r: number, i: number) =>
        i === m.radii.length - 1 ? fr.radius : r,
      );
      return [
        line(
          `clock rate · center ${fr.rate.toPrecision(5)} s/s · The held center clock ticks for ${duration(3600 * m.mean)} per distant hour.${m.breathing ? ` Rate swings from ${m.range[0].toPrecision(4)} to ${m.range[1].toPrecision(4)} s/s.` : ""}`,
          log(0.5 * (m.radii[0] as number), 2.6 * m.radius, 320),
          (r) => fr.rateAt(r),
          { sym: "nu" },
        ),
        {
          kind: "points",
          label: `${radii.length} shells · Outer radius ${F.distanceText(fr.radius)} · mass ${F.rounded(m.mass / get<Any>("levelEight").SUN)} solar masses · Peak compactness ${F.rounded(m.compactness)} · peak |pressure| / surface energy ${F.rounded(m.peakStress)} · ${stability}`,
          x: radii,
          y: radii.map((r) => fr.rateAt(r * (1 - 1e-10))),
          size: 4,
        },
      ];
    },
  },
  {
    id: "l14-shell-trace",
    title: "Center clock over time",
    topics: ["time-stasis-chamber"],
    source: { file: "lab/stasis-shells.js", lines: [69, 100] },
    calls:
      "stasisShells.create(preset, innerRadius, fieldLab.C, fieldLab.G).frame(i/(180·detail)).rate, .frame(phase).elapsed, .mean, .period",
    params: [
      choice("preset", "Shell arrangement", LABELS["stasis-shell-preset"], 0),
      { id: "innerRadius", sym: "r", label: "inner radius (m)", min: 1, max: 10000, step: 1, value: 1 },
      RESOLUTION,
    ],
    animate: true,
    axes: {
      x: { label: "far-away time", sym: "t", unit: "s" },
      y: { label: "center clock rate", sym: "nu", unit: "s/s" },
    },
    his: ["duration"],
    note: "His 181 samples over one period at 1× Resolution (viewer.js:2153-2170), from 0 s to his period (one hour for the stationary arrangements, one breath of a few milliseconds for the breathing one), with his 0.01 target and a cursor at the phase. Play runs the period once in his 9.5 s; a still is his phase 0.",
    series: (get, p, t) => {
      const L = lab(get);
      const name = pick(OPTIONS["stasis-shell-preset"], p.preset);
      const n = detailed(p, 181);
      const m = slot(get, "shell-trace", `${name}/${p.innerRadius}/${n}`, () => {
        const model = get<Any>("stasisShells").create(
          name,
          Math.max(1, Math.min(10000, p.innerRadius)),
          L.C,
          L.G,
        );
        return { model, rates: Array.from({ length: n }, (_, i) => model.frame(i / (n - 1)).rate as number) };
      });
      const phase = once(t);
      const now = m.model.frame(phase);
      const T: number = m.model.period;
      const duration = get<(s: number) => string>("his:duration");
      const lo = Math.min(m.model.range[0], 0.01);
      const hi = Math.max(m.model.range[1], 0.01);
      return [
        {
          kind: "line",
          sym: "nu",
          label: `Center clock rate ${now.rate.toPrecision(5)} s/s · cycle mean ${m.model.mean.toPrecision(5)} s/s · 0 s to ${duration(T)}`,
          x: lin(0, 1, n).map((f) => f * T),
          y: m.rates,
        },
        {
          kind: "line",
          label: `cursor · center clock has run ${sci(now.elapsed)} s of ${sci(now.time)} s`,
          x: [phase * T, phase * T],
          y: [lo, hi],
          dashed: true,
        },
        { kind: "hline", label: "0.01 target", y: 0.01 },
      ];
    },
  },
  {
    id: "l14-focus",
    title: "Hyper-focused temporal waves · steering lattice",
    topics: ["temporal-balance"],
    source: { file: "lab/stasis-focus.js", lines: [50, 72] },
    calls:
      "stasisFocus.create({focus: 10^L, zone, storage: storage ms / 1000}, fieldLab.C, fieldLab.G).{samples, rateAt(r) at 60·detail radii outside, mean, compactness, radius, energy, mass, steering, carrier, power, stable}",
    params: [
      { id: "L", sym: "L", label: "focus, log₁₀", min: 0, max: 14, step: 0.01, value: 7.78 },
      { id: "zone", label: "uniform zone (m)", min: 0.1, max: 100, step: 0.1, value: 1 },
      { id: "storage", label: "storage (ms)", min: 0.01, max: 100000, step: 0.01, value: 5.15 },
      RESOLUTION,
    ],
    axes: {
      x: { label: "radius r", sym: "r", unit: "m", scale: "log" },
      y: { label: "clock rate", sym: "nu", unit: "s/s", scale: "log" },
    },
    note: "The focused well itself, with the numbers his note prints. The 72 steering-lattice cubes of his scene are a drawing at a made-up radius and are not shown. His probe readings multiply this well by the rate of the reflector chamber underneath, which needs that chamber's full analysis (see the held-core plot).",
    series: (get, p) => {
      const L = lab(get);
      const F = slot(get, "focus", `${p.L}/${p.zone}/${p.storage}`, () =>
        get<Any>("stasisFocus").create(
          { focus: 10 ** p.L, zone: p.zone, storage: p.storage / 1000 },
          L.C,
          L.G,
        ),
      );
      const s: Any[] = F.samples;
      return [
        {
          kind: "line",
          sym: "nu",
          label: `inside the store · core ${F.mean.toPrecision(5)} s/s · compactness ${F.compactness.toPrecision(5)} · ${F.stable ? "inside" : "past"} his radial stability screen (focus ${F.stableFocus})`,
          x: s.map((v) => v.r),
          y: s.map((v) => v.rate),
        },
        line(
          `outside · radius ${sci(F.radius)} m · energy ${sci(F.energy)} J (${sci(F.mass)} kg) · power ${sci(F.power)} W · steering time ${sci(F.steering)} s · carrier ${sci(F.carrier)} Hz`,
          log(F.radius, 30 * F.radius, detailed(p, 60)),
          (r) => F.rateAt(r),
          { dashed: true },
        ),
      ];
    },
  },
  chargeScene(0),
  chargeClock(0),
  calmProfile("calm-all", CALM_PARTS.indexOf("calm-all")),
  {
    id: "calm-trace",
    title: "Clock rates while the chamber fills",
    topics: ["fill", "time-stasis-chamber"],
    source: { file: "lab/calm-chamber.js", lines: [43, 60] },
    calls:
      "calmChamber.create(part).rateAt(probes[probe].r, fillAt(T·i/(160·detail))) for the passenger and the selected probe, .elapsed(0, t), .period",
    params: [PART, choice("probe", "Clock (his click on a probe)", CALM_PROBE_LABELS, 0), RESOLUTION],
    animate: true,
    his: ["duration"],
    axes: {
      x: { label: "far-away time", sym: "t", unit: "s" },
      y: { label: "clock rate", sym: "nu", unit: "s/s", scale: "log", range: [0.005, 1] },
    },
    note: "His wave-trace tab for the calm chamber (viewer.js:2134-2151): 161 samples over one period (1× Resolution) for the passenger and, when another probe is selected, that probe; rates under 0.005 s/s sit on his axis floor. Play runs the period once in his 9.5 s and a still is his phase 0. Single parts do not change in time, so their lines are flat. The passenger's elapsed time (his clock card) is his own integral.",
    series: (get, p, t) => {
      const M = calmModel(get, p);
      const T: number = M.period;
      const ts = lin(0, T, detailed(p, 161));
      const now = once(t) * T;
      const fill: number = M.fillAt(now);
      const sel = pick<Any>(M.probes, p.probe);
      const floor = (v: number) => Math.max(v, 0.005); // viewer.js:2138
      const track = (r: number) => ts.map((u) => floor(M.rateAt(r, M.fillAt(u))));
      const duration = get<(s: number) => string>("his:duration");
      return [
        {
          kind: "line",
          sym: "nu",
          label: `Passenger clock ${M.rateAt(0, fill).toPrecision(4)} s/s${sel.key === "room" ? "" : ` · ${sel.label} ${M.rateAt(sel.r, fill).toPrecision(4)} s/s`}${M.part === "calm-all" ? ` · fill ${Math.round(100 * fill)}%` : ""} · 0 s to ${duration(T)}`,
          x: ts,
          y: track(0),
        },
        ...(sel.key === "room" ? [] : [{ kind: "line", label: sel.label, x: ts, y: track(sel.r) } as Series]),
        {
          kind: "line",
          label: `cursor ${now.toFixed(2)} s · passenger has aged ${M.elapsed(0, now).toPrecision(4)} s`,
          x: [now, now],
          y: [0.005, 1],
          dashed: true,
        },
        { kind: "hline", label: "1 s/s", y: 1 },
        { kind: "hline", label: "0.1 s/s", y: 0.1 },
        { kind: "hline", label: "0.01 s/s", y: 0.01 },
      ];
    },
  },
  {
    id: "kit-reflector",
    title: "A 13 × 13 sheet of chambers as a mirror",
    topics: ["temporal-reflector"],
    source: { file: "lab/toolkit.js", lines: [232, 257] },
    calls:
      "createTemporalCrystal().solve(13 × 13 sites per layer (layers) at spacing d, 2π·50e6/c, tuning, plane wave).field([x, d/2, z]) at the centres of his 168 × 104 cells × detail",
    params: [
      {
        id: "layers",
        label: "Layers",
        min: 1,
        max: 3,
        step: 1,
        value: 1,
        options: [1, 2, 3].map((n) => ({ value: n, label: String(n) })),
      },
      { id: "tuning", label: "Chamber tuning", min: -3, max: 3, step: 0.02, value: -1.2 },
      choice("spacing", "Spacing", ["3 m · half a wavelength", "4.5 m", "2 m"], 0),
      // his grid is already fine; past 2× a re-solve costs seconds
      { ...RESOLUTION, max: 2, options: RESOLUTION.options?.filter((o) => o.value <= 2) },
    ],
    animate: true,
    axes: { x: metres("x (wave travels →)", [-21, 21]), y: metres("z", [-13, 13]) },
    note: "His toolkit's own scene (toolkit.js:242-250): the same sites, wave number, tuning, incident wave and slice, at the centres of his 168 × 104 cells (1× Resolution; 2× halves them), on his fixed colour scale ±1.6; frames only turn the phase, on his 1.6 s cycle. Chambers are drawn where his picture draws them (every site, |z| ≤ 13 m). The labels give |ψ| at the points his two readouts average (behind the last sheet, and the echo in front); the percentages themselves and the Tune to resonance search are worked out inline in his toolkit and are not repeated.",
    series: (get, p, t) => {
      const layers = Math.max(1, Math.min(3, Math.round(p.layers)));
      const d = Number(pick(KIT_SPACING, p.spacing));
      const nx = Math.round(168 * (p.detail ?? 1)); // GW, GH (toolkit.js:240)
      const ny = Math.round(104 * (p.detail ?? 1));
      const s = slot(get, "kit", `${layers}/${p.tuning}/${d}/${nx}`, () => {
        const { sites, inc, sol } = kitSheet(get, layers, p.tuning, d);
        const re = new Float32Array(nx * ny);
        const im = new Float32Array(nx * ny);
        for (let j = 0; j < ny; j++)
          for (let i = 0; i < nx; i++) {
            // His cell centres (toolkit.js:249); row j here counts up from z = −13, his rows count down.
            const v = sol.field([-21 + (42 * (i + 0.5)) / nx, d / 2, -13 + (26 * (j + 0.5)) / ny]) || [0, 0];
            re[j * nx + i] = v[0];
            im[j * nx + i] = v[1];
          }
        const back = (layers - 1) * d;
        const behind = [back + 4, back + 6, back + 9].map((x) => mag(sol.field([x, d / 2, d / 2])));
        const echo = [-6, -8, -10].map((x) => {
          const v = sol.field([x, d / 2, d / 2]);
          const i = inc([x, d / 2, d / 2]);
          return Math.hypot(v[0] - (i[0] as number), v[1] - (i[1] as number));
        });
        const row = sites
          .filter((q) => q[1] === (sites[0] as number[])[1] && Math.abs(q[2] as number) <= 13)
          .map((q) => [q[0], q[2]]);
        return { re, im, behind, echo, row, back, count: sites.length };
      });
      const w = (TAU * t) / 1.6;
      const v = new Float32Array(nx * ny);
      const c = Math.cos(w);
      const sn = Math.sin(w);
      for (let i = 0; i < v.length; i++) v[i] = (s.re[i] as number) * c - (s.im[i] as number) * sn;
      const list = (xs: number[]) => xs.map((x) => x.toPrecision(3)).join(", ");
      return [
        {
          kind: "heatmap",
          sym: "psi",
          label: `wave ψ now · ${s.count} chambers, 13 × 13 per layer · |ψ| behind the last sheet at +4, +6, +9 m: ${list(s.behind)} · echo |ψ − incident| at x = −6, −8, −10 m: ${list(s.echo)} (incident wave = 1)`,
          nx,
          ny,
          x: [-21 + 21 / nx, 21 - 21 / nx],
          y: [-13 + 13 / ny, 13 - 13 / ny],
          v,
          range: [-1.6, 1.6],
        },
        pts2(`chambers (one row of each layer), ${d} m apart`, s.row, { size: 3 }),
      ];
    },
  },
];

const html = (line: number) => `time_machine.html:${line}`;
const kit = (line: number) => `lab/toolkit.js:${line}`;
const cos = (text: string): Difference => ({ severity: "cosmetic", text });
const miss = (text: string): Difference => ({ severity: "missing-feature", text });
const his = (text: string): Difference => ({ severity: "value", text: `His material: ${text}` });
const visual = (
  id: string,
  title: string,
  where: string,
  text: { shows: string; live: string; differences: Difference[]; reason?: string },
  sources: string[],
  plots: string[],
): Visual => ({
  id: `toolkit-${id}`,
  kind: "toolkit",
  title,
  where,
  ...text,
  sources,
  plots,
  status: "live",
});

const PLAY = miss(
  "His phase slider is not offered: the plot's own play clock stands in for his Play button, with no scrubbing.",
);
const ENERGY_LAW = miss(
  "His Temporal-wave energy menu is not offered; any power or energy figure uses its page-load setting (free temporal wave).",
);
const STASIS_SOURCES = [
  "lab/stasis-wave.js:202 solve(crystal) → sites, frames, emitters, core",
  "lab/stasis-wave.js:309 analyze(crystal, {radius, radial}) → lagPerW, tidePerW, power",
  "lab/stasis-search.js:9 the 600-direction engine his workers build",
  "lab/clock-rate-experiments.js:66 stasisPresets, :79 stasisPresetConfig (copied as data, checked by the test)",
];
const STASIS_SHOWS =
  "A 3D scene at Level 14 (model: beam-fed crystal): 6 to 20 beam arrays converging on the crystal at [24, 0, 0], its cubes, any designed cubes (Mantle violet, reflectors gold), emitters coloured by phase, sliding rings in the hollow core, five probe clocks, and wave energy against one bare beam (dB, −20 to top) on an axial, a cross and an outer plane. The note prints the held core's seconds per Earth second and the centre tide. Controls: structure preset (14 options), designed structure, laser discs, beam arrangement, phasing, arms, outer crystals and their distance, the crystal dials (pattern, unit, spacing, radius, hollow core, strength, frequency, aperture, canceller), laser power (log₁₀ W 30 to 52), tide limit, sliding rings 0 to 25, clock, field chips, view.";
const STASIS_LIVE =
  "Three plots, each with his Structure preset menu (his ten wave presets, his option labels). Scene (3D, metres): the crystal cubes, designed cubes split at 22 m, laser emitters and beam lines, with the core wave energy against one bare beam in the label. Held core (log-log): his core clock lag and centre tide per watt multiplied across his power slider's range, with a dot at the preset's own power and the sentence his note prints. Resonance: his 25 re-solves across ±1% of the carrier.";
const STASIS_DIFFS: Difference[] = [
  miss(
    "Only his structure preset menu is a control (his ten wave presets). The designed-structure, laser-disc, beam-arrangement, phasing, arms, outer-crystal and crystal dials, the Custom preset and the three Focusing-lattice presets (see the focus plot) are not offered.",
  ),
  miss(
    "The tide-limit and sliding-ring sliders are not offered; his power slider is the x axis of the held-core plot.",
  ),
  miss("The wave-energy map on three planes (dB) is not drawn; the label gives the core value only."),
  miss("Emitters are one colour (his are coloured by phase). The sliding rings are not drawn."),
  miss(
    "The five probe clocks are not drawn; only the held core's reading is given. The rider clock (ring factor), the off-centre, surface and outside lags are not shown.",
  ),
  cos(
    "The held-core plot draws his per-watt lag and tide as lines across his power range, with his weak-field screen (lag 0.05) as a line; the original prints one sentence at the chosen power, which is the labelled dot.",
  ),
  miss("The clock, field chips (energy, crests, temporal, gravity) and view menus are not offered."),
  cos(
    "The held-core analysis and the resonance are drawn on request (5 to 60 s), where his page fills them in from workers.",
  ),
  ENERGY_LAW,
];
const STASIS_REASON =
  "The energy map costs 4 to 14 ms per cell. The rider's ring factor and the off-centre probe lags are worked out inside his prepareStasis's inner apply (viewer.js:1551-1589), which his-source cannot run on its own: prepareStasis starts his analysis workers and reads the page's run state.";
const CALM_SOURCES = [
  "lab/calm-chamber.js:42 calmChamber.create(part).{rateAt, fillAt, elapsed, energyAt}",
  "lab/calm-chamber-data.js:1 calmChamberData (his exact static GR solve, exported by studies/calm_export.py)",
];
const CALM_START = his(
  "his Component menu opens this part at phase 0 (as here), while his toolkit step for the same part jumps to the end of the fill after 400 ms (toolkit.js:209); the two openings of his page disagree, and the still follows the menu.",
);
const calm = (
  index: number,
  shows: string,
  extra: string[],
  more: Difference[] = [],
  reason?: string,
): Visual =>
  visual(
    CALM_PARTS[index] as string,
    CALM_TITLES[index] as string,
    html(151 + index),
    {
      shows: `${shows} A cutaway on a log (or to-scale) radius out to 3 km: a disc coloured by the clock rate of a held clock at each radius, dot shells for the parts, six probe dots, a passenger figure. Controls: Component menu, radius scale (log or to scale), Play and phase (only the whole chamber and the lasers change), clicking a probe.`,
      live: "Clock rate of a held clock (s/s, log) against radius (m, log) over his tabulated radii for this part, with his six probe clocks as labelled dots; this part picked in the Component menu (his calm-part labels). A still is his phase 0; Play runs his period once in his 9.5 s.",
      differences: [
        cos("The coloured cutaway disc is drawn as a line of clock rate against radius."),
        miss(
          "The dot shells of the parts, the wave streaks, the laser beams and the passenger figure are not drawn.",
        ),
        miss("His To scale radius option is not offered; the radius axis is always logarithmic."),
        cos(
          "The room-centre probe (r = 0) is drawn at the axis's first tabulated radius, 0.3 m, since a log axis has no 0; its reading is his rate at r = 0.",
        ),
        miss("Clicking a probe to select it is not offered; all six probe readings are always shown."),
        PLAY,
        ...more,
      ],
      ...(reason ? { reason } : {}),
    },
    CALM_SOURCES,
    ["calm-all-profile", ...extra],
  );
const presetStep = (
  key: (typeof PRESET_KEYS)[number],
  where: string,
  title: string,
  extra: string[],
  more: Difference[] = [],
): Visual =>
  visual(
    `l14-preset-${key}`,
    title,
    where,
    {
      shows: `${STASIS_SHOWS} This entry is that scene opened at preset ${key} (${PRESET_NAMES[key]}), with the preset's own power, rings and tide limit.`,
      live: `${STASIS_LIVE} The same three plots as Level 14, with preset ${key} picked in their Structure preset menu.`,
      differences: [
        ...STASIS_DIFFS,
        miss("The toolkit step's caption and number list (typed text in toolkit.js) are not shown."),
        ...more,
      ],
      reason: STASIS_REASON,
    },
    STASIS_SOURCES,
    ["l14-stasis-scene", "l14-stasis-clock", "l14-stasis-spectrum", ...extra],
  );

const BEAM_CONTROLS =
  "Controls: aperture (disk, rings, cylinder, one emitter, dish), firing pattern, frequency (25, 50, 100 MHz), display, back-wave canceller, clock coupling, clock, field chips, view.";
const BEAM_DIFFS: Difference[] = [
  miss(
    "His field chips (energy, crests, temporal, gravity), the instantaneous/average menu and the view menu are not offered: only the energy layer is drawn.",
  ),
  miss("His clock menu is not offered: there is no selected clock, all five probes are always labelled."),
  ENERGY_LAW,
];
const STARLIGHT = miss(
  "The '× all starlight' comparison in his note is not shown: its starlight figure is a local constant inside his renderBeam (viewer.js:1194), which his-source cannot reach.",
);

export const visuals: Visual[] = [
  visual(
    "l12-chamber-icosahedron",
    "12 · Chamber icosahedron and beam · Chamber icosahedron · 12 chambers, gravitational near field",
    html(108),
    {
      shows:
        "A 3D scene: 12 chambers (10 solids each) on icosahedron vertices joined by 30 edges, rocking and stroking at the drive frequency; the weak-field clock lag around them (change with the drive on, or total) as a warped lattice, a well or three contour slices, with a ± legend of 8 × his scale; two probe clocks (inside, outside) with their rate and accumulated offset. Controls: array (research, bench), frequency (54 sweep values, default 0.32 Hz), drive phase (default reversed), array rocking, field (change, total), clock, view, slice, open one chamber, Play and phase.",
      live: "Two plots with his five menus (his option labels and defaults). Scene (3D, metres): the 120 solids, 12 chamber centres, 30 edges and the two probes with their drive-on minus drive-off rate in the labels, at his play pace. Map: his field on the plane z = 0, in units of his scale with the colour fixed at ±8 (change), or log₁₀ of the total lag.",
      differences: [
        cos(
          "The field is a flat heatmap of the plane z = 0 in a second plot, not a warped lattice, well or three slices in the scene.",
        ),
        miss("His view and slice menus are not offered."),
        cos(
          "The colour scale is linear in his units and capped at ±8; his is a signed log scale to the same ±8.",
        ),
        cos("The total-lag layer is coloured by log₁₀ of his value."),
        cos("Solids are dots of two sizes, not spheres to scale."),
        cos(
          "With rocking set to 0.16 Hz axis off his Frequency menu lists only its four frequencies; here the menu keeps all 54 and any other choice falls back to 0.32 Hz, as his menu does (clock-rate-experiments.js:273).",
        ),
        miss("The accumulated offset of the two clocks is not on these plots (it is on the trace plot)."),
        miss(
          "The clock menu and Open one chamber (a zoom) are not offered; both probes are always labelled.",
        ),
        cos(
          "The bench array is drawn in the research array's box, so it appears one fifth the size (camera).",
        ),
        PLAY,
      ],
    },
    [
      "lab/chamber-beam.js:24 chamberBeam.frame(lab, study, selection, time)",
      "lab/clock-rate-experiments.js:4 beamSelection (controls → selection)",
      "lab/clock-rate-sweep-data.js:1 clockRateSweepData",
    ],
    ["l12-icosahedron-scene", "l12-icosahedron-lag-map"],
  ),
  visual(
    "l12-near-trace",
    "Chamber beam clock-rate trace",
    html(301),
    {
      shows:
        "A 3D waterfall with two lanes (inside clock, outside clock): drive-on minus drive-off clock rate against time in a window of min(5, 3/f) seconds around the cursor, 120 steps, a zero line per lane, a cursor, and a note with the shared ± scale and the window's times. Same controls as the icosahedron scene.",
      live: "The same two traces on one pair of axes (rate against seconds), the same window sampled eight times as finely as his 120 steps (Resolution sets it), a cursor and a zero line; labels give each clock's rate now and its accumulated lag from his timeline, and the cursor label his note (shared scale and window times in his formats). Same four menus and defaults.",
      differences: [
        cos("Two lanes of a 3D waterfall are drawn as two lines on shared flat axes."),
        cos("Each label adds the accumulated lag, which the original shows on the clock cards."),
        cos(
          "Sampled at 960 steps (his 120 among them): his 120 steps alias the clocks' fast swing (about 140 turning points in the window), so his trace looks coarser than his function is.",
        ),
        PLAY,
      ],
    },
    [
      "lab/chamber-beam.js:44 frame.sample(p, true)",
      "lab/emitted-pulse.js:127 emittedPulse.timeline (accumulated lag)",
      "lab/viewer.js:2308 renderBeamTrace (window and step count), :33 sci, :2172 beamTime",
    ],
    ["l12-near-trace"],
  ),
  visual(
    "l12-frequency-sweep",
    "Level 12 chamber beam frequency sweep",
    html(355),
    {
      shows:
        "A chart of signed clock lag per hour against drive frequency (log axis, 0.02 to 20 Hz): dots for the original and reversed drive phase at the selected clock, lines at zero and ± the largest value, a vertical line and a larger dot at the selected frequency; below it a table of all readings (both phases and the swing at the drive frequency), a setup sentence and a hypothesis sentence. Controls: array, frequency, drive phase, array rocking, clock.",
      live: "The same two dot series against frequency (log axis, s per hour), lines at zero and ± the largest reading, and the selected frequency marked; the labels give the selected row's two lags, its rate against drive off and its swing. Menus: clock, array rocking, frequency, with his labels and defaults.",
      differences: [
        miss("The bench-scale array is not offered: research array only."),
        miss("The drive-phase menu is not offered; both phases are always labelled."),
        cos(
          "The selected frequency is marked by two larger dots, not a vertical line and one highlighted dot.",
        ),
        miss("The readings table, the setup sentence and the hypothesis sentence are not shown."),
        cos(
          "The 'One second on your clock per 100 reference seconds' panel sharing this tab belongs to Level 10 and is not here.",
        ),
      ],
      reason:
        "The bench-scale array rescales every reading by a factor formed inside his beamSelection (clock-rate-experiments.js:10), a file that reads the page's DOM at load, so only the research array is charted.",
    },
    [
      "lab/clock-rate-sweep-data.js:1 clockRateSweepData.readings, .without016HzRocking",
      "lab/clock-rate-experiments.js:216 drawSweep",
    ],
    ["l12-frequency-sweep", "chamber-beam-sweep"],
  ),
  visual(
    "l12-beam-sustained",
    "Beam · emitter array firing temporal waves · Sustained beam (continuous firing)",
    html(113),
    {
      shows: `A 3D scene of the steady beam: time-averaged intensity in dB against the focus (−30 to +3) on the axial plane z = 0 and on a cross-section through the focus at 24 m, gold −3 dB and blue −10 dB outlines, crest shading streaming along the beam, emitter dots (rear layer violet), five probes; a note with emitters, wavelength, half-power width, back ratio, focus lag, beam power and its relativity lag. ${BEAM_CONTROLS}`,
      live: "Two flat heatmaps from his own sustainedBeam: the axial plane on his 0.5 m grid with his −30 to +3 dB scale, his −3 and −10 dB outlines, the emitters and the five probes, and the cross-section at the focus with his −3 dB outline. The label is his note: emitters, frequency, wavelength, width at the focus, the share behind the array, the focus clock's lag, his free-wave note, the beam power and the lag from its gravity. Five menus with his labels and defaults.",
      differences: [
        cos("The two planes are two flat plots, not one 3D scene."),
        miss("The streaming crest shading is not drawn; the picture does not move."),
        STARLIGHT,
        cos("Emitters off the plane are projected onto it; the cross-section plot has no probe dots."),
        cos("The display menu is the choice between this plot and the pulse plot."),
        ...BEAM_DIFFS,
      ],
    },
    [
      "lab/viewer.js:1112 sustainedBeam (grids, width loop, back ratio, power, grLag), run as he wrote it",
      "lab/viewer.js:1735 temporalEnergyFactor, :1738 temporalEnergyNote, :10-49 his formats",
      "lab/emitted-pulse.js:43 emittedPulse.model({geometry, timing, frequency, coupling, cancel}, c)",
    ],
    ["l12-beam-sustained", "l12-beam-cross-section"],
  ),
  visual(
    "l12-beam-pulse",
    "Pulse in motion",
    html(113),
    {
      shows: `A 3D scene of one four-cycle burst leaving the emitters: a cloud of dots on a 31 × 11 × 11 grid whose size follows the field envelope (hidden under 1.6% of his display scale), emitters lit while they fire, five probes; Fire pulse plays one period once. The note gives emitters, frequency, wavelength, the focus/off-axis contrast and first arrivals. ${BEAM_CONTROLS}`,
      live: "The same grid in 3D (metres): dots where his envelope is at least 1.6% of his display scale, the emitters split into firing and idle, and the five probes labelled with their rate now and first arrival. A still is his phase 0, before firing; Play fires the period once in his 9.5 s. Five menus with his labels and defaults.",
      differences: [
        cos("Dot size follows the envelope in three steps (1.6–20%, 20–50%, over 50%), not continuously."),
        cos("His Fire pulse button is the plot's Play."),
        cos("The focus/off-axis contrast is on the trace plot, not here."),
        ...BEAM_DIFFS,
      ],
    },
    [
      "lab/emitted-pulse.js:52 model.at(p).{sample, earliest}",
      "lab/viewer.js:1208 renderPulseMap (grid and the 1.6% cut), :2668 tick (play pace)",
    ],
    ["l12-beam-pulse", "beam-pulse-slice"],
  ),
  visual(
    "l12-pulse-trace",
    "Chamber beam clock-rate trace (pulse)",
    html(301),
    {
      shows:
        "A 3D waterfall with five lanes (near axis, focus, off axis, far axis, behind): instantaneous fractional lag at each receiver over the whole period, 256 steps, a zero line per lane, a cursor, and a note with the shared ± scale. Same controls as the beam scene.",
      live: "The same five traces on one pair of axes (lag against nanoseconds since firing) with a zero line and a cursor carrying his note's shared scale; labels give each clock's rate now and the accumulated lag his clock cards print (his integral plus his non-linear timeline), and the focus label the contrast against the off-axis clock. A still is his phase 0. Five menus with his labels and defaults.",
      differences: [
        cos("Five lanes of a 3D waterfall are drawn as five lines on shared flat axes, with one zero line."),
        miss("His clock menu is not offered: there is no selected clock."),
        PLAY,
      ],
    },
    [
      "lab/emitted-pulse.js:119 model.lag(ψ), :80 at(p).integral, :122 nonlinearLag",
      "lab/emitted-pulse.js:127 emittedPulse.timeline",
      "lab/viewer.js:2555-2569 the page's timeline, contrast and integratedLag",
    ],
    ["l12-pulse-trace"],
  ),
  visual(
    "receiver-clocks",
    "Receiver clocks",
    html(279),
    {
      shows:
        "Two analog dials (reference, and the selected probe) and one card per probe with its current rate and accumulated offset (behind or ahead, first arrival). Control: the clock menu.",
      live: "No plot of its own: each scene's trace plot prints every probe's rate now and accumulated time in its series labels (near field, pulse, shells, calm chamber), with his cards' own accumulated values.",
      differences: [
        miss("The two dial faces are not drawn."),
        cos("The cards are series labels on four different plots, not one panel."),
        miss(
          "For the Level 13 and 14 crystal scenes the cards' offsets (lag × time) are not shown anywhere.",
        ),
        miss("The clock menu is not offered; all probes are listed."),
      ],
      reason:
        "The dial hand angles are a display stretch of the same numbers, with no model output of their own.",
    },
    [
      "lab/viewer.js:2175 renderBeamProbes",
      "lab/emitted-pulse.js:127 emittedPulse.timeline(…).read(i, t).{rate, lag}, :80 at(p).integral",
      "lab/calm-chamber.js:55 elapsed(r, t)",
      "lab/stasis-shells.js:71 frame(fraction).elapsed",
    ],
    ["l12-near-trace", "l12-pulse-trace", "l14-shell-trace", "calm-trace"],
  ),
  visual(
    "l13-crystal-map",
    "13 · Temporal crystal",
    html(41),
    {
      shows:
        "A 3D scene: a disk beam focused on a hollow crystal at [24, 0, 0]; intensity against the bare beam's core intensity (dB, −25 to top) on the axial plane and a cross-section, cream 0 dB and coral +10 dB outlines, the sites as small icosahedra or dots, emitters, five probe clocks; a note with sites, core intensity ×, core lag, Bragg spacing, stored energy and power. Controls: pattern, unit, spacing (1 to 12 m, 3.16), radius (3 to 16, 11), hollow core (0 to 8, 1.24), strength (7 options, 5), frequency (10 to 150 MHz, 50), aperture, canceller, coupling, clock, field chips, view, two buttons.",
      live: "A flat heatmap of the axial plane from his own crystalMap (0.5 m grid, dB against the bare beam at the core) on his −25 dB-to-top colour scale with his 0 dB and +10 dB outlines, the sites near the plane, the emitters and the five probes labelled with amplitude and lag; the labels give sites, Core intensity × (his rounding), bare-beam core lag and Bragg spacing. The ten crystal controls with his ranges, labels and defaults.",
      differences: [
        cos("One flat plot of the axial plane, not a 3D scene."),
        miss("His cross-section plane is not drawn."),
        cos(
          "Only sites within half a spacing of the plane are drawn, as dots; emitters are projected onto the plane.",
        ),
        miss("Stored energy, volume and power are not shown."),
        cos("His Q readout is on the spectrum plot."),
        miss("The crest animation is not drawn; the picture does not move."),
        miss("The clock, field chips and view menus are not offered."),
        ENERGY_LAW,
      ],
      reason:
        "Stored energy, volume and power in his note are formed inside his renderCrystalMap (viewer.js:1390-1402), which paints the page and cannot be run on its own.",
    },
    [
      "lab/temporal-crystal.js:56 build, :74 solve, :51 braggSpacing",
      "lab/stasis-wave.js:8 scatteringStrength",
      "lab/viewer.js:1268 crystalSolve (the call sequence), :1278 crystalProbes, :1321 crystalMap (run as he wrote it)",
    ],
    ["l13-crystal-map", "one-beam-crystal-wave"],
  ),
  visual(
    "l13-crystal-spectrum",
    "Temporal crystal: core build-up by frequency",
    html(301),
    {
      shows:
        "A chart on a log y axis (×0.01 upward) against frequency over ±18% of the beam frequency, 49 points: a gold line 'Core intensity vs beam alone', a violet line 'Past the crystal (transmission)', and a vertical line at the selected beam frequency. Same controls as the crystal scene.",
      live: "The same two lines against MHz on a log axis from the same 49 solves, floored at his ×0.01, with a vertical line at the beam frequency labelled with his Q sentence from his own crystalQuality; labels give both values at the beam frequency. The ten crystal controls with his defaults.",
      differences: [
        cos("Drawn on request in one go (about a second); his fills in a few points at a time."),
        cos("The y axis top is automatic; his is 1.08 × log₁₀ of the peak (at least ×2)."),
      ],
    },
    [
      "lab/viewer.js:1296 the 49-solve sweep, :1311 crystalQuality (run as he wrote it)",
      "lab/temporal-crystal.js:74 solve",
    ],
    ["l13-crystal-spectrum", "one-beam-crystal-tune"],
  ),
  visual(
    "l13-crystal-optimize",
    "Find the best spacing and core · Match spacing to the beam (Bragg)",
    html(202),
    {
      shows:
        "Two buttons with no picture of their own. Find the best spacing and core tries about 132 layouts (spacing 0.82 to 1.25 × Bragg, six hollow-core sizes) and 25 finer ones, prints 'Trying i of n layouts · best so far ×…', then writes the best spacing and core into the controls and prints 'Best: spacing … m, core … m → core intensity × …'. The Bragg button writes the Bragg spacing into the spacing box.",
      live: "Every layout his search tries, as a dot at its spacing and hollow core (metres) coloured by log₁₀ core intensity ×, his 25 finer tries smaller, and the best layout labelled with his sentence in his rounding; the Bragg spacing is in the label. The crystal controls except spacing and hollow core.",
      differences: [
        cos("The original shows no picture of the tries; they are drawn as coloured dots."),
        miss("The result is not written back into the other plots' spacing and hollow-core controls."),
        miss("The progress line is not shown; the search is drawn on request in one go."),
        miss("The Bragg button is not a control; its value is printed."),
      ],
    },
    [
      "lab/viewer.js:1426 optimizeCrystal (the tries and the sentence)",
      "lab/temporal-crystal.js:51 braggSpacing",
    ],
    ["l13-crystal-optimize"],
  ),
  visual(
    "l14-stasis-wave",
    "14 · Time stasis chamber · Beam-fed crystal",
    html(127),
    {
      shows: STASIS_SHOWS,
      live: `${STASIS_LIVE} All three open on his selected preset, A.`,
      differences: STASIS_DIFFS,
      reason: STASIS_REASON,
    },
    STASIS_SOURCES,
    ["l14-stasis-scene", "l14-stasis-clock", "l14-stasis-spectrum"],
  ),
  visual(
    "l14-stasis-spectrum",
    "Crystal resonance",
    html(301),
    {
      shows:
        "A chart on a log y axis against carrier frequency over ±1%, 25 points: one gold line 'Core wave energy relative to one bare beam' and a vertical line at the carrier. Same controls as the Level 14 scene.",
      live: "The same line against MHz on a log axis from the same 25 re-solves, with a vertical line at the carrier; the label gives the peak and its frequency. Control: his structure preset (ten presets), opening on A.",
      differences: [
        miss("Only the preset menu is a control; the other structure dials are not offered."),
        cos("Drawn on request in one go (2 to 10 s); his fills in point by point from a worker."),
        cos("The label adds the peak value and frequency, which the original does not print."),
      ],
    },
    ["lab/stasis-search.js:37 runStasisSpectrum (the loop)", "lab/stasis-wave.js:202 solve(crystal, f).core"],
    ["l14-stasis-spectrum", "crystal-resonance"],
  ),
  visual(
    "l14-stasis-ranking",
    "Compare tested chamber designs",
    html(202),
    {
      shows:
        "A table from the 'Find best under limits' button: one row per tested design (22 named designs plus the current one), with lag per hour at the power budget, centre tide and a result (Best under limits, Eligible, Outside weak-field screen, Above tide limit, near tide limit), sorted by lag per watt; the best eligible design is then applied to the scene. Controls: the Level 14 power and tide-limit sliders.",
      live: "One dot per tested design, ranked by lag per watt: lag per hour at the budget (s per hour, log) against rank, each label carrying the design's name, lag per hour and centre tide; his weak-field screen as a line. Slider: his power budget (log₁₀ W 30 to 52, default 47).",
      differences: [
        cos("A table is drawn as ranked dots with the rows in the labels."),
        miss(
          "The result column's wording is not shown and the tide limit is not applied; the weak-field screen is a line.",
        ),
        miss("The tide-limit slider is not offered."),
        miss(
          "The 'Current design' row is left out (the page's current design is preset A, already in the list).",
        ),
        miss("The best design is not applied to the scene plot."),
        cos("Runs on one thread and takes minutes; his page spreads it over workers."),
      ],
      reason:
        "The result column's wording (eligible, near tide limit) is decided inside his searchStasis (viewer.js:1474-1494), which starts his workers and writes the page.",
    },
    [
      "lab/clock-rate-experiments.js:103 stasisCandidates (copied as data, checked by the test)",
      "lab/stasis-wave.js:309 analyze",
      "lab/viewer.js:1504 searchStasis",
    ],
    ["l14-stasis-ranking"],
  ),
  visual(
    "l14-shells",
    "Concentric shells · exact GR",
    html(127),
    {
      shows:
        "A 3D scene of nested sphere outlines (three great circles each) at the shell radii, the outer shell moving in the breathing arrangement, each coloured by the clock rate (or the clock-rate swing) inside it, and the held centre clock; a note with mean rate, range, radius, mass in Suns, compactness, peak stress and stability. Controls: shell arrangement (5, default 16 stationary), inner radius (1 to 10,000 m, default 1), drawing scale (log, physical), field colouring (rate, swing), Play and phase.",
      live: "Clock rate of a held clock (s/s, log) against radius (m, log): one step per shell, with a dot just inside each shell at the rate his view colours it with; the labels are his note in his formats (ticks per distant hour, rate swing, outer radius, solar masses, peak compactness, peak stress, his stability sentence). His shell-arrangement menu and inner radius with his ranges and defaults; a still is his phase 0, Play runs one cycle in his 9.5 s.",
      differences: [
        cos("Sphere outlines coloured by rate are drawn as a rate-against-radius line."),
        miss(
          "The drawing-scale and field-colouring menus are not offered; the clock-rate-swing colouring is not shown.",
        ),
        miss("His swing sentence (the centre's deviation from the cycle mean) is not shown."),
        PLAY,
      ],
      reason:
        "The centre's swing from the cycle mean is formed inside his renderStasisShells (viewer.js:1974), which paints the page.",
    },
    [
      "lab/stasis-shells.js:46 stasisShells.create(preset, innerRadius, c, G)",
      "lab/viewer.js:1974 renderStasisShells (the note), :10-61 his formats; lab/level8-model.js:5 SUN",
    ],
    ["l14-shells", "nested-shells"],
  ),
  visual(
    "l14-shell-trace",
    "Center clock over time",
    html(301),
    {
      shows:
        "A chart of the centre clock's rate over one period (181 samples), a line at the 0.01 target, a cursor at the phase, time labels '0 s' and the period, and a note 'Center clock rate … s/s · cycle mean … s/s'. Same controls as the shells scene.",
      live: "The same 181 samples against far-away seconds from 0 s to his period, the 0.01 target line and a cursor at the phase; labels give his note and the elapsed centre-clock time. His shell-arrangement menu and inner radius with his defaults; a still is his phase 0.",
      differences: [
        cos(
          "The cursor label adds the elapsed centre-clock time, which the original shows on the clock card.",
        ),
        miss(
          "His sentence under the trace (stationary or integrated across the moving exterior) is not shown.",
        ),
        PLAY,
      ],
    },
    ["lab/stasis-shells.js:69 frame(fraction).{rate, elapsed}", "lab/viewer.js:2153 renderShellTrace"],
    ["l14-shell-trace"],
  ),
  visual(
    "l14-focus",
    "Hyper-focused temporal waves · steering lattice",
    html(127),
    {
      shows:
        "The Level 14 reflector-chamber scene with 72 small steering-lattice cubes just outside it and inward streaks; every probe reads the focused well times the chamber's own rate; a long note with core rate, compactness, radius, energy, steering time, carrier, power and stability. Controls: focus (log₁₀ 0 to 14, default 7.78), uniform zone (0.1 to 100 m, 1), storage (0.01 to 100,000 ms, 5.15), plus every Level 14 control.",
      live: "The focused well alone: clock rate (s/s, log) against radius (m, log) from his 161 samples inside the store and his exterior rate outside it; labels give core rate, compactness, stability, radius, energy, mass, power, steering time and carrier. The three focus inputs with his ranges and defaults.",
      differences: [
        miss("The chamber scene, the 72 lattice cubes and the inward streaks are not drawn."),
        cos("The well's profile, which the original does not draw, is plotted to carry the numbers."),
        miss(
          "Probe readings (well × the reflector chamber's own rate) are not shown; the core rate is the well alone.",
        ),
        miss("The Level 14 structure controls are not offered on this plot."),
        ENERGY_LAW,
      ],
      reason:
        "The 72 steering-lattice cubes are a drawing at a made-up radius. The being's reading needs the reflector chamber's rate from his prepareStasis (see the Level 14 reason).",
    },
    [
      "lab/stasis-focus.js:50 stasisFocus.create({focus, zone, storage}, c, G)",
      "lab/viewer.js:2033 focusModel",
    ],
    ["l14-focus", "focus-profile", "focus-sweep"],
  ),
  visual(
    "l15-chamber",
    "1 · New base Time Chamber · charged sphere pairs breathing in sync",
    html(143),
    {
      shows:
        "The Level 1 chamber scene (Core Magnet, three Orbit Magnets, six spheres, its clock-lag field and probe clocks) with the three sphere pairs breathing in step, zig-zag springs from core to spheres, a glow and two expanding rings; a rider card with peak speed 0.26c and loss 62.6 s per hour. Controls: the Level 1 controls. The toolkit's first three steps circle the Core Magnet, the Orbit Magnets or the spheres.",
      live: "The chamber's ten solids in 3D (metres) from his chamber function with the pattern fixed at sync, on his view's clock (his 2 s window every 9.5 s), in his body tones; his 0.45 s trails, his turning clearance envelope, and his paintChargeChamber's coil springs and two expanding breath rings. The label gives the spheres' distance from the centre and the chamber time. Resolution sets the trail and envelope sampling.",
      differences: [
        miss(
          "Geometry only: the clock-lag field and probe clocks of the Level 1 scene are on the Level 1 plots.",
        ),
        miss("The spheres' glow at full breathing speed is not drawn."),
        cos(
          "Trails and breath rings are drawn at full strength; his fade with age (the engine has no line opacity here). Trails are sampled four times as densely as his 36 steps, through his points.",
        ),
        miss("The rider card (0.26c, 62.6 s per hour) is not shown."),
        miss("The toolkit steps' highlight circles are not drawn."),
        miss("The Level 1 controls (speed, sources, probe distance) are not offered."),
        cos("Solids are dots of three sizes, not spheres to scale."),
      ],
      reason:
        "The glow is a canvas fill with no geometry. The rider card's numbers are formed inside his Level 1 render (viewer.js:171-177), which paints the page.",
    },
    [
      "lab/model.js:43 fieldLab.chamberLocal(t, s, 'sync')",
      "lab/viewer.js:2223 paintChargeChamber (springs and breath rings, run unmodified)",
      "lab/viewer.js:906 Level 1 trails (fieldLab.snapshot over the last 0.45 s), :915 clearance envelope (fieldLab.chamberFrame)",
    ],
    ["l15-chamber-scene"],
  ),
  visual(
    "l15-hyper",
    "2 · Hyper Time Cube · 12 chambers on an icosahedron",
    html(144),
    {
      shows:
        "The Level 12 icosahedron scene with the chambers 7 m from the centre sliding ±0.25 m in step while their spheres breathe in sync, and the gravity field of the moving masses; same controls as Level 12's near field except the experiment menu.",
      live: "The same two plots as the Level 12 icosahedron (3D scene; z = 0 field map) with his Level 15 selection: sync pattern, 7 m, 0.25 m stroke. Menus: array, frequency, rocking (and field on the map) with his labels and defaults.",
      differences: [
        cos(
          "The field is a flat heatmap of the plane z = 0 in a second plot, not a warped lattice, well or slices.",
        ),
        miss("His view and slice menus are not offered."),
        cos("The colour scale is linear in his units and capped at ±8; his is a signed log scale."),
        cos(
          "The drive-phase menu is left out: with the chambers sliding in step it changes nothing in his function.",
        ),
        cos("Solids are dots of two sizes, not spheres to scale."),
        miss("The clock menu and Open one chamber are not offered."),
        PLAY,
      ],
    },
    [
      "lab/chamber-beam.js:24 chamberBeam.frame with {pattern: 'sync', radiusM: 7, cornerStroke: .25}",
      "lab/clock-rate-experiments.js:194 the Level 15 selection",
    ],
    ["l15-hyper-scene", "l15-hyper-lag-map", "hyper-time-cube-geometry", "hyper-time-cube-emitter"],
  ),
  visual(
    "l15-emitter",
    "3 · Temporal Emitter · the Hyper Time Cube breathing",
    html(145),
    {
      shows: `The Level 12 beam scene forced to one emitter firing together: a single point source at 50 MHz sending out a four-cycle burst (the toolkit opens it on Pulse in motion). ${BEAM_CONTROLS}`,
      live: "The pulse-cloud plot opening on one emitter, fire together, 50 MHz: dots where his envelope passes 1.6% of his display scale, the emitter and the five probes. A still is his phase 0; Play fires once in his 9.5 s. Five menus with his labels.",
      differences: [
        cos("Dot size follows the envelope in three steps, not continuously."),
        cos("His Fire pulse button is the plot's Play."),
        ...BEAM_DIFFS,
      ],
    },
    [
      "lab/emitted-pulse.js:43 model({geometry: 'single', timing: 'flat', …})",
      "lab/clock-rate-experiments.js:37 the forced settings",
    ],
    ["l15-emitter-pulse", "one-emitter-pulse-cut", "one-emitter-source-trace"],
  ),
  visual(
    "l15-laser",
    "4 · Temporal Laser · 48 emitters on a 47.9 m dish",
    html(146),
    {
      shows: `The Level 12 beam scene forced to the dish, focus timing, 50 MHz: 48 emitters on a hemisphere 48.1 m from the focus and the steady beam in dB against the focus on the axial plane and a cross-section (the toolkit opens it on Sustained beam). ${BEAM_CONTROLS}`,
      live: "The sustained-beam heatmaps opening on the dish, from his own sustainedBeam: the axial plane on his 0.6 m grid (−30 to +3 dB, his −3 and −10 dB outlines) with the 48 emitters projected and the five probes, and the cross-section at the focus; the label is his note (2.6 m width at the focus, the share behind the dish, the beam power and its gravity lag). Five menus with his labels.",
      differences: [
        cos("The two planes are two flat plots, not one 3D scene."),
        miss("The crest shading is not drawn; the picture does not move."),
        STARLIGHT,
        cos("Emitters are projected onto the plane."),
        ...BEAM_DIFFS,
      ],
    },
    [
      "lab/emitted-pulse.js:9 DISH_RADIUS, DISH_UNITS",
      "lab/emitted-pulse.js:43 model({geometry: 'dish', timing: 'focus', frequency: 50e6, …})",
      "lab/viewer.js:1112 sustainedBeam, run as he wrote it",
    ],
    ["l15-laser-beam", "l15-laser-cross-section", "laser-dish-assembly", "laser-beam"],
  ),
  ...CHARGE_KEYS.map((name, i) =>
    visual(
      `l15-${name}`,
      CHARGE_LABELS[i] as string,
      html(147 + i),
      {
        shows:
          "The Level 14 scene drawing for a complete searched design: every chamber around the core (inner ones and outer 'Temporal reflectors'), eight mirror-symmetric lasers, the wave-energy map in dB on three planes, five probe clocks, and a note with the held core's seconds per Earth second and centre tide at the design's power. Controls: Component menu, wave solve (gravity at 1/1000, or off) for the shifted design, laser power, tide limit, sliding rings, clock, field chips, view.",
        live: `The two Level 15 plots with this design picked in their Component menu (his labels). Scene (3D, metres): every chamber split at 22 m, the mirror-symmetric laser emitters and the eight beam lines, with the core wave energy against one bare beam. Held core (drawn on request): his lag and tide per watt across his power slider's range with a dot at the power his menu sets${i === 2 ? ", rescaled to his search's gravity run as his default Wave solve (gravity at 1/1000) does, with his CHARGE_FLAT_LAG_PER_W read from his viewer" : ""}.`,
        differences: [
          miss("The wave-energy map on three planes is not drawn."),
          miss("The five probe clocks are not drawn; only the held core's reading is given."),
          ...(i === 2
            ? [
                miss(
                  "His Wave solve menu is not offered; the plot shows its page default (gravity at 1/1000).",
                ),
              ]
            : []),
          miss(
            "The tide-limit and sliding-ring sliders are not offered; his power slider is the x axis of the held-core plot.",
          ),
          cos(
            "The held-core plot draws his per-watt lag and tide as lines across his power range, with his weak-field screen as a line; the original prints one sentence at the set power, which is the labelled dot.",
          ),
          miss("The clock, field chips and view menus are not offered."),
          ENERGY_LAW,
        ],
        reason:
          "The energy map on three planes is too slow to draw; the ring rider is formed inside his prepareStasis's inner apply, which his-source cannot run on its own.",
      },
      [
        "lab/designed-structures.js:16 designs, :30 sites(name, center, [])",
        "lab/stasis-wave.js:202 solve, :309 analyze",
        "lab/clock-rate-experiments.js:156 the Level 15 crystal object",
        ...(i === 2 ? ["lab/viewer.js:1461 CHARGE_FLAT_LAG_PER_W, :1557 the search rescale"] : []),
      ],
      [chargeId(0, "scene"), chargeId(0, "clock")],
    ),
  ),
  calm(
    0,
    "The passenger's empty 5 m room on its own, drawn as a sphere outline: every clock runs at 1 s/s.",
    ["stasis-core-flat-clock"],
    [miss("The 5 m room outline is not drawn.")],
    "Alone, this part's rate is 1 s/s everywhere, so its line is flat; the content of his scene is the picture and its text.",
  ),
  calm(
    1,
    "The room wall: layers at 5.25, 5.8, 6.35 and 6.9 m and the face where the waves start, with the clock rate the wall causes on its own.",
    ["room-wall-shielding-budget"],
  ),
  calm(
    2,
    "The load-bearing crystal as ten log-spaced layers from the room wall out to 1 km, with the clock rate it causes on its own.",
    ["graded-crystal-cell-size"],
  ),
  calm(
    3,
    "The stored waves as 120 inward streaks between the walls, with the clock rate their energy causes on its own.",
    ["stored-waves-clock-profile", "calm-wave-energy"],
  ),
  calm(4, "The outer wall as one layer at about 1 km, with the clock rate it causes on its own.", []),
  calm(
    5,
    "Eight lasers at the cube corners of the outer wall firing inward while the fill runs (period twice his 7.5 s fill time).",
    ["fill-the-chamber-clock"],
    [miss("The eight laser beams are not drawn."), CALM_START],
    "The laser mass is outside his static model, so this part's rate is 1 s/s everywhere; the eight beams are a drawing.",
  ),
  calm(
    6,
    "Every part together while the store fills over 7.5 s: the passenger's clock falls from 0.55 to 0.0086 s/s; the note prints fill % and the passenger clock.",
    ["calm-room-rate", "calm-wave-energy", "chamber-cutaway-clock-rate"],
    [CALM_START],
  ),
  visual(
    "calm-trace",
    "Clock rates while the chamber fills",
    html(301),
    {
      shows:
        "A chart on a log y axis (0.005 to 1 s/s, gridlines at 1, 0.1 and 0.01) over one period, 161 samples: the passenger's clock rate and the selected probe's, a cursor, labels '0 s' and the period, and a note 'Passenger clock … s/s · fill …%'. Controls: Component menu, clicking a probe, Play and phase.",
      live: "The same 161 samples on the same log axis (0.005 to 1, floored there) with the three gridlines: the passenger, the selected probe when it is not the passenger, and a cursor; the labels give his note and the passenger's elapsed time. Menus: his Component menu's calm parts and the probe (his probe labels, default the passenger). A still is his phase 0.",
      differences: [
        cos("His probe is picked by clicking its dot in the scene; here it is a menu."),
        cos(
          "His trace has no part of its own (it follows the Component menu); this plot opens on the whole chamber.",
        ),
        cos(
          "The cursor label adds the passenger's elapsed time, which the original shows on the clock card.",
        ),
        miss(
          "His sentence under the trace (the laser energy budget, or that the part does not change) is not shown.",
        ),
        PLAY,
      ],
    },
    ["lab/viewer.js:2134 renderCalmTrace", ...CALM_SOURCES],
    ["calm-trace", "calm-room-fill"],
  ),
  visual(
    "kit-reflector",
    "Temporal Reflector · One sheet of chambers: a mirror",
    kit(75),
    {
      shows:
        "A 2D picture (x −21 to 21 m, z −13 to 13 m, 168 × 104 cells, at y = half a spacing) of the wave Re[ψ e^{iφ}] around a 13 × 13 sheet of chambers in a 50 MHz plane wave from the left, on a 1.6 s cycle, with the chambers as dots; rows 'Wave energy passing through' and 'Thrown back' in %, layers, spacing, 'Chambers per layer 13 × 13'. Controls: layers (1, 2, 3), chamber tuning (−3 to 3, default −1.2), spacing (3, 4.5, 2 m), Tune to resonance.",
      live: "The same slice at the centres of his 168 × 104 cells as a heatmap of his solved wave turning on his 1.6 s cycle, on his fixed ±1.6 colour scale, with the chambers where his picture draws them; the label gives the chamber count and |ψ| at the six points his two readouts average. Layers, tuning and spacing with his ranges, labels and defaults.",
      differences: [
        miss(
          "The two percentage rows are not shown; the amplitudes they are averaged from are printed instead.",
        ),
        miss("The Tune to resonance button is not offered."),
      ],
      reason:
        "His two percentages are averages squared inside his toolkit's update (toolkit.js:252-254, 280-281), and Tune to resonance is a search inside the same closure; his-source runs top-level functions of lab/viewer.js only, and toolkit.js is one DOM-bound closure.",
    },
    [
      "lab/toolkit.js:242 reflectorScene.solve",
      "lab/temporal-crystal.js:74 createTemporalCrystal().solve(sites, k, strength, incident)",
    ],
    ["kit-reflector", "reflector-sheet-wave"],
  ),
  presetStep("P", kit(60), "Temporal Crystal A · The crystal tuned for eight lasers", [
    "eight-lasers-layout",
    "crystal-gain",
    "crystal-resonance",
  ]),
  presetStep("M", kit(65), "Eight Temporal Lasers at Crystal A", []),
  presetStep("S", kit(70), "Temporal Mantle · Echoes timed to land in step", ["mantle-per-watt"]),
  presetStep("R", kit(80), "Temporal Reflectors · The energy store", [
    "reflector-slice-sites",
    "reflector-per-watt",
  ]),
  presetStep(
    "best",
    html(183),
    "★ Compact reflector test · symmetric sources, 25 rings",
    [],
    [
      miss(
        "The 25 sliding rings and the rider clock's 0.00083 s/s are not shown: the structure and held core are the reflector preset's.",
      ),
    ],
  ),
];
