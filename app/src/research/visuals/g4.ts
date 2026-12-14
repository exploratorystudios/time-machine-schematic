// Group g4: the Time Stasis Chamber section of the explainer (index.html 640-776), 13 GIFs.
// Every plotted number is a call into stasisFocus / calmChamber (lab/*.js) or, for the load-bearing
// crystal comparison, the verbatim output of his studies/stasis_envelope2.py:
//   cd research-archive/temporal-field-tests/temporal-field-lab/studies && python3 -B -c "
//   import json,stasis_envelope2 as s
//   runs=[[1.0,0,0,0.088,0.0086],[0.8,-0.9,0.9,0.088,0.0086]]
//   print(json.dumps([dict(args=a,result=s.run(*a)) for a in runs],indent=1))" > g4-stasis-envelope.json
import type { Series } from "@/plot/contract";
import {
  type Any,
  detailed,
  grid,
  type LabGetter,
  lin,
  line,
  memo,
  type PlotDef,
  RESOLUTION,
} from "../plot-def";
import envelope from "./data/g4-stasis-envelope.json";
import type { Visual } from "./types";

/** GM_sun/c² in metres, his constant (studies/radiation_ball.py:5, hollow_core.py:7). Unit conversion only. */
const MSUN = 1476.6;

const lab = (get: LabGetter) => get<Any>("fieldLab");
const chamber = (get: LabGetter) =>
  memo(get, "g4-chamber", () => {
    const K = get<Any>("calmChamber");
    return { K, inv: K.inventory as Any, all: K.create("calm-all") as Any };
  });

// Number formatting only, to print his values the way his GIFs print them.
const int = (n: number) => Math.round(n).toLocaleString("en-US");
const sig = (n: number, d: number) => Number(n.toPrecision(d));
const million = (n: number, d = 1) => `${(n / 1e6).toFixed(d)} million`;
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
/** 9.398e-6 → "9.4 × 10⁻⁶"; with d = 0 and a mantissa of 1, "10⁻¹⁶". */
const sci = (n: number, d = 1) => {
  const [m, e] = n.toExponential(d).split("e");
  const pow = `10${[...String(Number(e))].map((c) => SUP[c] ?? c).join("")}`;
  return d === 0 && m === "1" ? pow : `${m} × ${pow}`;
};

const circle = (R: number, n = 181) => {
  const a = lin(0, 2 * Math.PI, n);
  return { x: a.map((v) => R * Math.cos(v)), y: a.map((v) => R * Math.sin(v)) };
};
const upright = (label: string, x: number, lo: number, hi: number): Series => ({
  kind: "line",
  label,
  x: [x, x],
  y: [lo, hi],
  dashed: true,
});

/** His radial grid between the room wall face and the outer wall, ends included. */
const storeRadii = (get: LabGetter) =>
  memo(get, "g4-store-radii", () => {
    const { inv } = chamber(get);
    const D = get<Any>("calmChamberData");
    const lo: number = inv.waves_start;
    const hi: number = inv.outer_radius;
    return [lo, ...(D.radii as number[]).filter((r) => r > lo && r < hi), hi];
  });

/** Local frequency in MHz: the far-away frequency over the local clock rate (final_chamber2.py:5). */
const localMHz = (get: LabGetter, r: number) => {
  const { inv, all } = chamber(get);
  return inv.far_MHz / all.rateAt(r, 1);
};

/** Frame durations (s) of his GIFs, read from assets/*.gif: the live plots step through the same frames. */
const frames = (n: number, dt: number, last: number, first = dt) => [
  first,
  ...Array.from({ length: n - 2 }, () => dt),
  last,
];
export const GIF_FRAMES = {
  graded: frames(57, 0.08, 1.3),
  walls: frames(67, 0.08, 3.24),
  hour: frames(61, 0.07, 1.9),
  fill: frames(61, 0.09, 3.19),
  stored: frames(51, 0.08, 3.24, 0.56),
  chamber: [
    1.26,
    1.26,
    ...Array.from({ length: 12 }, () => 0.09),
    0.18,
    1.26,
    1.26,
    1.26,
    ...Array.from({ length: 25 }, () => 0.09),
    3.2,
  ],
};
/** The frame his GIF shows `t` seconds after it starts, looping. */
export const gifFrame = (t: number, durs: number[]) => {
  const total = durs.reduce((a, b) => a + b, 0);
  let x = ((t % total) + total) % total;
  for (let k = 0; k < durs.length; k++) {
    x -= durs[k] ?? 0;
    if (x < 0) return k;
  }
  return durs.length - 1;
};
/**
 * The same clock run continuously: exactly k at the start of frame k, held through the frame's
 * extra time over the GIF's base frame time, then on to k + 1; the last frame holds to the loop.
 */
export const gifClock = (t: number, durs: number[]) => {
  const total = durs.reduce((a, b) => a + b, 0);
  const dt = Math.min(...durs);
  let x = t % total;
  if (x < 0) x += total;
  let start = 0;
  for (let k = 0; k < durs.length - 1; k++) {
    const d = durs[k] ?? dt;
    if (x < start + d) {
      const pos = k + Math.min(1, Math.max(0, (x - start - (d - dt)) / dt));
      const r = Math.round(pos);
      return Math.abs(pos - r) < 1e-9 ? r : pos;
    }
    start += d;
  }
  return durs.length - 1;
};
/** Between his exported radii, `per` log-even radii each (his own radii kept); per = 1 is his grid. */
const refine = (rs: number[], per: number) =>
  per <= 1
    ? rs
    : rs.flatMap((r, i) => {
        const next = rs[i + 1];
        if (next == null) return [r];
        if (r <= 0) return lin(r, next, per + 1).slice(0, -1);
        return lin(Math.log(r), Math.log(next), per + 1)
          .slice(0, -1)
          .map((v, k) => (k === 0 ? r : Math.exp(v)));
      });
/** The GIFs' easing of frame number to phase (their readouts match it frame for frame). */
const smooth = (u: number) => 3 * u * u - 2 * u * u * u;

/** The wall GIFs' marker: from the outer wall in to the room wall face, at log-radius phase u. */
const sweepRadius = (get: LabGetter, u: number) => {
  const { inv } = chamber(get);
  return inv.outer_radius * (inv.waves_start / inv.outer_radius) ** u;
};

/** Display map of the cutaway only: drawn radius = log10(1 + r / 1 m). */
const drawn = (r: number) => Math.log10(1 + r);

const run = (i: number) => {
  const r = envelope[i];
  if (!r) throw new Error("g4-stasis-envelope.json: missing run");
  return r;
};

/**
 * The focus sweep of the radiation ball: one of his profiles per step, picked by core density
 * (the first is his near-uniform ball, focus ×1.00; the last reaches ×10⁸), and his create() at
 * that profile's own focus. A step is solved the first time it is shown (his create() bisects).
 */
const BALL_LG = [-4, ...lin(-1.5, 6.23, 24)];
const ballStep = (t: number) => Math.min(BALL_LG.length - 1, Math.floor(((t % 9) / 8) * BALL_LG.length));
const ball = (get: LabGetter, k: number, detail = 1) =>
  memo(get, `g4-ball-${k}-${detail}`, () => {
    const F = get<Any>("stasisFocus");
    const L = lab(get);
    const p = F.profile(10 ** (BALL_LG[k] ?? 0));
    const focus: number = p.rc / p.edge;
    const m = F.create({ focus }, L.C, L.G);
    const x: number[] = [];
    const energy: number[] = [];
    const n: number = p.rs.length;
    const stride = Math.max(1, Math.round(40 / detail));
    for (let i = 0; i < n; i += i + stride < n ? stride : 1) {
      x.push(p.rs[i]);
      energy.push(p.rhos[i] / p.edge);
    }
    const s: Any[] = m.samples;
    return {
      focus,
      x,
      energy,
      r: s.map((v) => v.r / m.radius),
      rate: s.map((v) => v.rate / m.edgeRate),
      focusRatio: m.focusRatio as number,
      divide: (m.edgeRate / m.mean) as number,
    };
  });
const focusText = (f: number) => (f < 1e5 ? `×${int(f)}` : `×10^${Math.log10(f).toFixed(1)}`);

/** The log-radius cutaway of the two chamber GIFs: his clock rate at each radius and his three radii. */
const cutaway = (o: {
  id: string;
  title: string;
  topics: string[];
  note: string;
  state: (all: Any, inv: Any, t: number) => { fill: number; rings: number };
  legend: boolean;
}): PlotDef => ({
  id: o.id,
  title: o.title,
  topics: o.topics,
  source: { file: "lab/calm-chamber.js", lines: [39, 48] },
  calls: o.legend
    ? "calmChamber.create('calm-all').rateAt(r, fill); calmChamber.inventory.{room_radius, waves_start, wall_thickness, outer_radius, face_chambers, crystal_chambers, outer_chambers, outer_MHz, wave_earths, total_mass_suns, max_compactness}, on a (120·detail + 1)² grid"
    : "calmChamber.create('calm-all').rateAt(r, fillAt(t)); calmChamber.inventory.{room_radius, waves_start, outer_radius, fill_seconds}, on a (120·detail + 1)² grid",
  params: [RESOLUTION],
  animate: true,
  aspect: "equal",
  axes: {
    x: { label: "log radius: drawn at log₁₀(1 + r / 1 m)", range: [-3.4, 3.4] },
    y: { label: "log radius: drawn at log₁₀(1 + r / 1 m)", range: [-3.4, 3.4] },
  },
  note: o.note,
  series: (get, p, t) => {
    const { inv, all } = chamber(get);
    const { fill, rings: n } = o.state(all, inv, t);
    const E = 3.4;
    const N = detailed(p, 121);
    const rings = memo(get, `g4-rings-${o.legend}`, (): Series[] => [
      {
        kind: "line",
        label: o.legend ? `The Stasis Core: the room, ${inv.room_radius} m radius` : "room",
        ...circle(drawn(inv.room_radius)),
      },
      {
        kind: "line",
        label: o.legend
          ? `The room wall: ${inv.wall_thickness.toFixed(1)} m, ${int(sig(inv.face_chambers, 2))} tiny chambers · Temporal Crystal: to ${(inv.outer_radius / 1e3).toFixed(2)} km, ${million(inv.crystal_chambers, 0)} chambers`
          : "room wall",
        ...circle(drawn(inv.waves_start)),
      },
      {
        kind: "line",
        label: o.legend
          ? `Outer wall: ${million(inv.outer_chambers)} chambers, ${inv.outer_MHz.toFixed(0)} MHz · Static solution: ${inv.total_mass_suns.toFixed(3)} Suns, ${((2 * inv.outer_radius) / 1e3).toFixed(2)} km across, peak compactness ${inv.max_compactness.toFixed(3)}`
          : "outer wall",
        ...circle(drawn(inv.outer_radius)),
      },
    ]);
    return [
      {
        kind: "heatmap",
        sym: "nu",
        label: o.legend
          ? `Passenger’s clock ${all.rateAt(0, fill).toFixed(4)} s/s · Stored waves: ${int(sig(inv.wave_earths, 2))} Earths of them`
          : "clock rate (s/s)",
        nx: N,
        ny: N,
        x: [-E, E],
        y: [-E, E],
        range: [0, 1],
        v: grid([-E, E], [-E, E], N, N, (x, y) => all.rateAt(10 ** Math.hypot(x, y) - 1, fill)),
      },
      ...rings.slice(0, n),
    ];
  },
});

export const defs: PlotDef[] = [
  {
    id: "radiation-ball-balance",
    title: "What trapped radiation does in a round box",
    topics: ["temporal-balance"],
    source: { file: "lab/stasis-focus.js", lines: [48, 73] },
    calls:
      "stasisFocus.create({focus}, C, G) at focus = rc / edge of stasisFocus.profile(rc): samples[].rate / edgeRate, edgeRate / mean, focusRatio",
    formulas: ["code-focus", "paper-eq22"],
    animate: true,
    axes: {
      x: { label: "radius ÷ outer edge", sym: "r", range: [0, 1] },
      y: { label: "clock rate ÷ edge clock rate", sym: "nu", range: [0, 1] },
    },
    note: "The focus steps through 25 of his solved balls, ×1 to ×10⁸. His model has no room wall: the left end is the centre of the ball, where his uniform core sits. The GIF's curve is a drawing; this is the solved profile. The wave energy of the same balls is the plot radiation-ball-wave-energy.",
    series: (get, _p, t) => {
      const b = ball(get, ballStep(t));
      return [
        {
          kind: "line",
          sym: "nu",
          label: `clock rate · Focus: room wall ÷ edge ${focusText(b.focusRatio)} · Room clock vs. edge clock ÷ ${b.divide.toFixed(1)}`,
          x: b.r,
          y: b.rate,
        },
      ];
    },
  },
  {
    id: "radiation-ball-wave-energy",
    title: "What trapped radiation does in a round box: wave energy",
    topics: ["temporal-balance"],
    source: { file: "lab/stasis-focus.js", lines: [14, 28] },
    calls: "stasisFocus.profile(rc): rhos / edge over rs, focus = rc / edge, every (40 / detail)th of his rs",
    formulas: ["code-focus", "paper-eq22"],
    params: [RESOLUTION],
    animate: true,
    axes: {
      x: { label: "radius ÷ outer edge", sym: "r", range: [0, 1] },
      y: { label: "wave energy ÷ edge wave energy (log scale)", sym: "uE", scale: "log", range: [1, 1e8] },
    },
    note: "The same 25 balls as radiation-ball-balance, read straight from his profile(): energy density at each radius over the density at the edge. The GIF's curve is a drawing; this is the solved profile.",
    series: (get, p, t) => {
      const b = ball(get, ballStep(t), p.detail ?? 1);
      return [
        {
          kind: "line",
          sym: "uE",
          label: `wave energy (log scale) · Focus: room wall ÷ edge ${focusText(b.focus)}`,
          x: b.x,
          y: b.energy,
        },
      ];
    },
  },
  {
    id: "three-sevenths-compactness",
    title: "The three-sevenths benchmark",
    topics: ["temporal-balance"],
    source: { file: "lab/stasis-focus.js", lines: [14, 28] },
    calls:
      "stasisFocus.profile(rc, 8e-3): focus = rc / edge, compactness = 2·mass, at 204·detail + 1 core densities",
    formulas: ["code-focus", "paper-eq23"],
    params: [RESOLUTION],
    animate: true,
    axes: {
      x: { label: "focus", scale: "log", range: [1, 1e10] },
      y: { label: "compactness", range: [0, 1] },
    },
    note: "The curve is traced the way his stableLimit() does it: one profile per core density, no bisection, and drawn behind the dot as in the GIF. 3/7 is the analytic limit in his comment (stasis-focus.js:10), drawn as the constant.",
    series: (get, p, t) => {
      const F = get<Any>("stasisFocus");
      const n = detailed(p, 205);
      const c = memo(get, `g4-three-sevenths-${n}`, () => {
        const x: number[] = [];
        const y: number[] = [];
        for (const lg of [-4, ...lin(-2, 8.2, n)]) {
          const p = F.profile(10 ** lg, 8e-3);
          x.push(p.rc / p.edge);
          y.push(2 * p.mass);
        }
        return { x, y };
      });
      const i = Math.min(c.x.length - 1, Math.floor(((t % 9) / 8) * c.x.length));
      const fx = c.x[i] ?? 1;
      const fy = c.y[i] ?? 0;
      return [
        { kind: "line", label: "compactness", x: c.x.slice(0, i + 1), y: c.y.slice(0, i + 1) },
        { kind: "hline", label: "3/7", y: 3 / 7 },
        { kind: "hline", label: "1 = black hole", y: 1, bad: true },
        {
          kind: "points",
          label: `Focus ×10^${Math.log10(fx).toFixed(1)} · Compactness ${fy.toFixed(3)}`,
          x: [fx],
          y: [fy],
          size: 6,
        },
      ];
    },
  },
  {
    id: "load-bearing-crystal-to-scale",
    title: "Give the crystal a second job",
    topics: ["load-bearing-crystal"],
    source: {
      file: "research-archive/temporal-field-tests/temporal-field-lab/studies/stasis_envelope2.py",
      lines: [6, 28],
    },
    calls:
      "stasis_envelope2.run(1.0, 0, 0, 0.088, 0.0086), run(0.8, -0.9, 0.9, 0.088, 0.0086): Ro, M × calmChamber.inventory.room_radius; calmChamber.inventory.off_clock",
    aspect: "equal",
    axes: {
      x: { label: "km", range: [-16.5, 16.5] },
      y: { label: "km", range: [-16.5, 16.5] },
    },
    note: "Drawn to scale. Ro and M are the unmodified output of his Python run() (data/g4-stasis-envelope.json), in units of the room radius; km and Suns are unit conversions with his 5 m room and his GM☉/c² = 1476.6 m. Both runs hold the same 5 m room at 0.0086 s/s (the last argument of run). The 0.55 s/s with the waves off is the priced chamber's off_clock, as in the GIF; his two runs themselves return 0.692 and 0.626 s/s.",
    series: (get) => {
      const { inv } = chamber(get);
      const L: number = inv.room_radius;
      const w = run(0).result;
      const b = run(1).result;
      const stress = Math.abs(run(1).args[1] ?? 0) * 100;
      const km = (r: { Ro: number }) => (r.Ro * L) / 1e3;
      const suns = (r: { M: number }) => (r.M * L) / MSUN;
      return [
        {
          kind: "line",
          label: `Waves alone: ${(2 * km(w)).toFixed(0)} km across · ${suns(w).toFixed(1)} Suns`,
          ...circle(km(w)),
        },
        {
          kind: "line",
          label: `80% waves + 20% load-bearing crystal: ${(2 * km(b)).toFixed(1)} km across · ${suns(b).toFixed(2)} Suns, about ${(w.Ro / b.Ro).toFixed(0)}× smaller, ${(w.M / b.M).toFixed(0)}× lighter · Crystal stress: ${stress.toFixed(0)}% of relativity’s limit · Price: with the waves off, the room still runs ${inv.off_clock.toFixed(2)} s/s`,
          ...circle(km(b)),
        },
      ];
    },
  },
  {
    id: "stasis-core-flat-clock",
    title: "Start with a room for the passenger",
    topics: ["stasis-core"],
    source: { file: "lab/calm-chamber.js", lines: [39, 48] },
    calls:
      "calmChamber.create('calm-all').rateAt(r, 1); calmChamber.inventory.{room_radius, waves_start}, at 200·detail + 1 radii",
    params: [RESOLUTION],
    axes: {
      x: { label: "radius r", sym: "r", unit: "m" },
      y: { label: "clock rate (s/s)", sym: "nu", range: [0, 1] },
    },
    note: "The rate is drawn across the room only, as in the GIF; the dashed lines are the room wall and where the stored waves begin beyond it. One rate for every point of the room is the zero-force, zero-tide statement in data form: the export holds the rate constant inside the cavity (calm_export.py:49), it is not a separate force computation.",
    series: (get, p) => {
      const { inv, all } = chamber(get);
      const rs = lin(0, inv.room_radius, detailed(p, 201));
      const room: number = all.rateAt(0, 1);
      return [
        line(`Clock, chamber full ${room.toFixed(4)} s/s`, rs, (r) => all.rateAt(r, 1), { sym: "nu" }),
        upright(`the room wall · Radius ${inv.room_radius} m`, inv.room_radius, 0, 1),
        upright("stored waves beyond it", inv.waves_start, 0, 1),
      ];
    },
  },
  {
    id: "room-wall-shielding-budget",
    title: "Put a wall between the room and the waves",
    topics: ["room-wall"],
    source: { file: "lab/calm-chamber-data.js", lines: [2, 2] },
    calls:
      "calmChamber.inventory.{wall_inner, waves_start, wall_thickness, face_swing, block_efolds, face_GHz, face_chambers, wall_earths}; fieldLab.C",
    axes: {
      x: { label: "radius r", sym: "r", unit: "m" },
      y: { label: "wave swing, log scale", sym: "A", scale: "log" },
    },
    note: "A budget, not a solve: his data holds only the two ends (the swing at the face and block_efolds e-folds below it, his 10⁻¹⁶ target), joined here by a straight line on the log axis as in the GIF. Layer marks sit half a local wavelength apart (C / face frequency / 2 = 4.57 cm); their height carries no value. The oscillating stored wave of the GIF is not drawn: its amplitude away from the face is not in his data.",
    series: (get) => {
      const { inv } = chamber(get);
      const cell = lab(get).C / (inv.face_GHz * 1e9) / 2;
      const floor = inv.face_swing * Math.exp(-inv.block_efolds);
      const n = Math.ceil(inv.wall_thickness / cell);
      const xs = Array.from({ length: n }, (_, k) => inv.waves_start - k * cell);
      return [
        {
          kind: "line",
          label: `wave swing, log scale: ${inv.block_efolds.toFixed(0)} e-folds · A ${inv.wall_thickness.toFixed(1)} m reflector`,
          x: [inv.wall_inner, inv.waves_start],
          y: [floor, inv.face_swing],
        },
        {
          kind: "points",
          label: `room wall · ~${n} layers · ${int(sig(inv.face_chambers, 2))} chambers face the waves · Modeled wall mass: ${inv.wall_earths.toFixed(0)} Earths`,
          x: xs,
          y: xs.map(() => inv.face_swing),
          size: 2.5,
        },
        {
          kind: "points",
          label: `stored waves, ${inv.face_GHz.toFixed(2)} GHz here · swing ${sci(inv.face_swing)}`,
          x: [inv.waves_start],
          y: [inv.face_swing],
          size: 6,
        },
        {
          kind: "points",
          label: `target ≈ ${sci(floor, 0)}`,
          x: [inv.wall_inner],
          y: [floor],
          size: 6,
        },
      ];
    },
  },
  {
    id: "local-wave-frequency",
    title: "Tune each wall for the wave it sees",
    topics: ["room-wall"],
    source: { file: "lab/calm-chamber.js", lines: [34, 48] },
    calls:
      "calmChamber.inventory.far_MHz / calmChamber.create('calm-all').rateAt(r, 1); calmChamber.inventory.{waves_start, outer_radius, face_GHz, outer_MHz, face_chambers, outer_chambers, wall_thickness}; fieldLab.C; r on his radii with detail − 1 log-even radii between each pair",
    params: [RESOLUTION],
    animate: true,
    axes: {
      x: { label: "radius r", sym: "r", unit: "m", scale: "log" },
      y: { label: "local wave frequency", sym: "f", unit: "MHz", scale: "log" },
    },
    note: "Local frequency = far-away frequency ÷ local clock rate (final_chamber2.py:5). The GIF shows it as the readout above a travelling wave packet; the packet is a drawing and is not reproduced, so the readout rides on the frequency curve instead. The marker runs continuously through the GIF's 67 frames with its easing (log radius at phase 3u² − 2u³), so at each frame it prints the GIF's readout. Cell spans are half the local wavelength, C / frequency / 2. At the face his grid interpolation reads 3.25 GHz; the wall's 3.28 GHz is his inventory value.",
    series: (get, p, t) => {
      const { inv } = chamber(get);
      const C: number = lab(get).C;
      const rs = refine(storeRadii(get), Math.round(p.detail ?? 1));
      const r0 = sweepRadius(get, smooth(gifClock(t, GIF_FRAMES.walls) / 66));
      const f0 = localMHz(get, r0);
      const lo: number = inv.outer_MHz;
      const hi: number = inv.face_GHz * 1e3;
      return [
        line("local frequency", rs, (r) => localMHz(get, r), { sym: "f" }),
        {
          kind: "points",
          label: f0 >= 1000 ? `${(f0 / 1000).toFixed(2)} GHz` : `${f0.toFixed(0)} MHz`,
          x: [r0],
          y: [f0],
          size: 6,
        },
        upright(
          `room wall · ${inv.face_GHz.toFixed(2)} GHz · ${int(sig(inv.face_chambers, 2))} units on the inner face · Modeled room wall: ${inv.wall_thickness.toFixed(1)} m thick. Inner cells span ${((C / (inv.face_GHz * 1e9) / 2) * 100).toFixed(2)} cm; outer cells span ${(C / (inv.outer_MHz * 1e6) / 2).toFixed(0)} m.`,
          inv.waves_start,
          lo,
          hi,
        ),
        upright(
          `outer wall · ${inv.outer_MHz.toFixed(0)} MHz · ${million(inv.outer_chambers)} units, ${(C / (inv.outer_MHz * 1e6) / 2).toFixed(0)} m across`,
          inv.outer_radius,
          lo,
          hi,
        ),
      ];
    },
  },
  {
    id: "graded-crystal-cell-size",
    title: "Grade the Temporal Crystal",
    topics: ["room-wall"],
    source: { file: "lab/calm-chamber.js", lines: [34, 48] },
    calls:
      "calmChamber.inventory.far_MHz / calmChamber.create('calm-all').rateAt(r, 1); cell = fieldLab.C / local frequency / 2; calmChamber.inventory.{far_MHz, waves_start, outer_radius}; r on his radii with detail − 1 log-even radii between each pair",
    params: [RESOLUTION],
    animate: true,
    axes: {
      x: { label: "radius r (Outer wall → Room face)", sym: "r", unit: "m", scale: "log", reverse: true },
      y: { label: "Local frequency (log scale)", sym: "f", unit: "MHz", scale: "log" },
    },
    note: "The curve uses his static clock rate: local frequency = far-away frequency ÷ local clock rate (final_chamber2.py:5). Cell spacing is half the local wavelength. As in the GIF the axis runs from the outer wall (left) to the room face (right), and the marker runs continuously through its 57 frames, log-even from the outer wall to the room face.",
    series: (get, p, t) => {
      const { inv } = chamber(get);
      const C: number = lab(get).C;
      const rs = refine(storeRadii(get), Math.round(p.detail ?? 1));
      const r0 = sweepRadius(get, gifClock(t, GIF_FRAMES.graded) / 56);
      const f0 = localMHz(get, r0);
      return [
        line("Local frequency", rs, (r) => localMHz(get, r), { sym: "f" }),
        { kind: "line", label: "marker line", x: [r0, r0], y: [localMHz(get, inv.outer_radius), f0] },
        {
          kind: "points",
          label: `${r0.toFixed(2)} m from center · ${f0.toFixed(1)} MHz locally · ${((C / (f0 * 1e6) / 2) * 100).toFixed(2)} cm per cell · ${inv.far_MHz.toFixed(2)} MHz far away`,
          x: [r0],
          y: [f0],
          size: 6,
        },
      ];
    },
  },
  {
    id: "outer-wall-units",
    title: "Close the wave store with the outer wall",
    topics: ["outer-wall"],
    source: { file: "lab/calm-chamber-data.js", lines: [2, 2] },
    calls:
      "fieldLab.C / calmChamber.inventory.outer_MHz / 2; calmChamber.inventory.{outer_chambers, outer_MHz}",
    aspect: "equal",
    axes: {
      x: { label: "m", range: [-10.5, 10.5] },
      y: { label: "m", range: [-10.5, 10.5] },
    },
    note: "Seven neighbouring units of the outer wall, to scale: half a wavelength apart at his 50 MHz (C / frequency / 2). The GIF's two wave-field panels (one chamber against a sheet of chambers) are drawn, not computed, and are not reproduced; neither are its two back columns of units, whose spacing is not in his data.",
    series: (get) => {
      const { inv } = chamber(get);
      const gap = lab(get).C / (inv.outer_MHz * 1e6) / 2;
      const ys = Array.from({ length: 7 }, (_, k) => (k - 3) * gap);
      return [
        {
          kind: "points",
          label: `Wall units ${gap.toFixed(0)} m apart · ${million(inv.outer_chambers)} Time Chambers on the outer boundary, at ${inv.outer_MHz.toFixed(0)} MHz`,
          x: ys.map(() => 0),
          y: ys,
          size: 6,
        },
      ];
    },
  },
  {
    id: "stored-waves-clock-profile",
    title: "Keep the wave energy between the walls",
    topics: ["stored-waves"],
    source: { file: "lab/calm-chamber.js", lines: [39, 48] },
    calls:
      "calmChamber.create('calm-all').rateAt(r, fill) over calmChamberData.radii with detail − 1 log-even radii between each pair; fill × calmChamber.inventory.wave_earths",
    params: [RESOLUTION],
    animate: true,
    axes: {
      x: { label: "radius r", sym: "r", unit: "m", scale: "log", range: [0.5, 3000] },
      y: { label: "clock rate", sym: "nu", range: [0, 1] },
    },
    note: "A sequence of static models, not a time evolution: the fill runs 0 → 1 continuously through the GIF's 51 frames with its easing (fill = 3u² − 2u³), so at each frame the room clock prints the GIF's readout. Between his 21 exported fills, rateAt blends the two nearest solves linearly. The dashed uprights are the edges of the GIF's shaded bands.",
    series: (get, p, t) => {
      const { inv, all } = chamber(get);
      const per = Math.round(p.detail ?? 1);
      const rs = memo(get, `g4-stored-radii-${per}`, () =>
        refine(
          (get<Any>("calmChamberData").radii as number[]).filter((r) => r >= 0.5 && r <= 3000),
          per,
        ),
      );
      const fill = smooth(gifClock(t, GIF_FRAMES.stored) / 50);
      const off = memo(get, `g4-waves-off-${per}`, () =>
        line("waves off (crystal and walls only)", rs, (r) => all.rateAt(r, 0), { dashed: true }),
      );
      return [
        line(
          `Waves stored ${int(fill * inv.wave_earths)} Earths · Room clock ${all.rateAt(0, fill).toFixed(4)} s/s`,
          rs,
          (r) => all.rateAt(r, fill),
          { sym: "nu" },
        ),
        off,
        upright("room", inv.room_radius, 0, 1),
        upright("crystal + waves", inv.waves_start, 0, 1),
        upright("crystal + waves (outer edge)", inv.outer_radius, 0, 1),
      ];
    },
  },
  {
    id: "fill-the-chamber-clock",
    title: "Feed the chamber with eight Temporal Lasers",
    topics: ["fill"],
    source: { file: "lab/calm-chamber.js", lines: [39, 48] },
    calls:
      "calmChamber.create('calm-all').rateAt(0, fillAt(t)); calmChamber.inventory.{power_W, fill_seconds}, at 200·detail + 1 times",
    params: [RESOLUTION],
    animate: true,
    axes: {
      x: { label: "far-away time t", sym: "t", unit: "s" },
      y: { label: "Passenger’s clock (s/s)", sym: "nu", scale: "log" },
    },
    note: "An energy budget stepping through static profiles, not a solved transient. The marker runs continuously through the GIF's 61 frames, t = k/60 of his fill_seconds (7.54 s) at frame k, so at each frame the clock prints the GIF's readout; the GIF prints its times as k/60 of 7.5 s.",
    series: (get, p, t) => {
      const { inv, all } = chamber(get);
      const n = detailed(p, 201);
      const curve = memo(get, `g4-fill-curve-${n}`, () =>
        line("Passenger’s clock", lin(0, inv.fill_seconds, n), (s) => all.rateAt(0, all.fillAt(s)), {
          sym: "nu",
        }),
      );
      const s = (inv.fill_seconds * gifClock(t, GIF_FRAMES.fill)) / 60;
      const rate = all.rateAt(0, all.fillAt(s));
      const inside = 3600 * rate;
      return [
        curve,
        {
          kind: "points",
          label: `${s.toFixed(1)} s at ${sci(inv.power_W, 0)} W (no loss) · Passenger’s clock ${rate.toFixed(4)} s/s · 1 hour outside = ${inside >= 1800 ? `${Math.round(inside / 60)} min` : `${inside.toFixed(0)} s`} inside`,
          x: [s],
          y: [rate],
          size: 6,
        },
        upright("Lasers filling: full", inv.fill_seconds, all.rateAt(0, 1), all.rateAt(0, 0)),
      ];
    },
  },
  cutaway({
    id: "fill-chamber-cutaway",
    title: "Feed the chamber with eight Temporal Lasers: cutaway",
    topics: ["fill"],
    note: "A log-radius cutaway through the centre. Colour is his clock rate at each radius on a fixed 0 to 1 s/s scale; the three circles are his room, room-wall face and outer wall. The log radius map log₁₀(1 + r) is this plot's own display scale (the GIF does not give its own). His model is spherically symmetric and holds no chamber positions or laser directions, so the dots and the laser beams of the GIF are not drawn. Runs continuously through the GIF's 61 frames (fill at k/60 of his fill time at frame k), as the clock plot does.",
    state: (all, inv, t) => ({
      fill: all.fillAt((inv.fill_seconds * gifClock(t, GIF_FRAMES.fill)) / 60),
      rings: 3,
    }),
    legend: false,
  }),
  cutaway({
    id: "chamber-cutaway-clock-rate",
    title: "The Time Stasis Chamber, assembled",
    topics: ["time-stasis-chamber"],
    note: "A log-radius cutaway through the centre. Colour is his clock rate at each radius on a fixed 0 to 1 s/s scale; the three circles are his room, room-wall face and outer wall, appearing in the GIF's order (room, room wall, outer wall at its frame 15). The log radius map log₁₀(1 + r) is this plot's own display scale (the GIF does not give its own). His model is spherically symmetric and holds no chamber positions or laser directions, so the dots and the laser beams of the GIF are not drawn. The fill follows the GIF's 44 frames, run continuously: empty while it builds, then fill = 3u² − 2u³ over frames 18 to 36, then full, so at each frame the passenger's clock prints the GIF's readout. The circles appear at whole frames.",
    state: (_all, _inv, t) => {
      const k = gifClock(t, GIF_FRAMES.chamber);
      return { fill: k < 18 ? 0 : smooth(Math.min(1, (k - 18) / 18)), rings: k < 1 ? 1 : k < 15 ? 2 : 3 };
    },
    legend: true,
  }),
  {
    id: "calm-room-hour",
    title: "An hour outside. About half a minute inside.",
    topics: ["clock-result"],
    source: { file: "lab/calm-chamber.js", lines: [39, 48] },
    calls: "T × calmChamber.create('calm-all').rateAt(0, 0), T × calmChamber.create('calm-all').rateAt(0, 1)",
    animate: true,
    axes: {
      x: { label: "distant time T", sym: "t", unit: "s", range: [0, 3600] },
      y: { label: "time on each clock, same scale", sym: "tau", unit: "s", range: [0, 3600] },
    },
    note: "Two held static states compared over one distant hour (not the fill ramp), running continuously through the GIF's 61 frames, T = k/60 h at frame k. The GIF shows three dials on one scale; here each clock's reading is a line on one linear scale, so the full static profile stays near the bottom: 30.92 s of 3600.",
    series: (get, _p, t) => {
      const { all } = chamber(get);
      const off: number = all.rateAt(0, 0);
      const full: number = all.rateAt(0, 1);
      const Ts = lin(0, 3600, 101);
      const T = (3600 * gifClock(t, GIF_FRAMES.hour)) / 60;
      return [
        { kind: "line", label: `Distant clock ${(T / 3600).toFixed(2)} h`, x: Ts, y: Ts },
        {
          kind: "line",
          label: `Waves off ${((T * off) / 60).toFixed(2)} min`,
          x: Ts,
          y: Ts.map((v) => v * off),
          dashed: true,
        },
        {
          kind: "line",
          sym: "tau",
          label: `Full static profile ${(T * full).toFixed(2)} s · The full static model gives ${(3600 * full).toFixed(2)} seconds per distant hour`,
          x: Ts,
          y: Ts.map((v) => v * full),
        },
        { kind: "points", label: "the three clocks now", x: [T, T, T], y: [T, T * off, T * full], size: 6 },
      ];
    },
  },
];

const CC = "lab/calm-chamber.js";
const CD = "lab/calm-chamber-data.js:2 calmChamberData.inventory (written by studies/calm_export.py:63-68)";

export const visuals: Visual[] = [
  {
    id: "temporal-balance.gif",
    kind: "gif",
    title: "Temporal Balance",
    where: "index.html:654",
    shows:
      "A radiation-only ball while the focus sweeps ×1 to ×10⁸. One frame, x from 'room wall' to 'outer edge' (no ticks or units): violet wave energy on a log scale and green clock rate. Readouts: 'Focus: room wall ÷ edge ×1 … ×25,890 … ×10^7.1' and 'Room clock vs. edge clock ÷ 1.0 … ÷ 60.1', with 'one over the fourth root of the focus. Exact.' and the caption 'At focus ×10,000, the inner clock runs at one tenth of the edge rate.' No controls.",
    live: "Two plots stepping through 25 of his solved balls, focus ×1 to ×10⁸, on x = radius ÷ outer edge (0 to 1): clock rate ÷ edge clock rate (linear, 0 to 1) with the readouts 'Focus: room wall ÷ edge' and 'Room clock vs. edge clock ÷', and wave energy ÷ edge wave energy (log scale, 1 to 10⁸) with the focus readout. A Resolution control on the wave-energy plot.",
    differences: [
      {
        severity: "cosmetic",
        text: "The two curves are on two plots (the engine has one value axis per plot); the GIF overlays them in one frame.",
      },
      {
        severity: "cosmetic",
        text: "y axes have labels, ticks and units (÷ edge value); the GIF's have none.",
      },
      {
        severity: "value",
        text: "His material: the GIF's curves are a drawing, smooth from a 'room wall' to the edge; his solved profile (stasisFocus.profile/create) is flat in the uniform core and then steep, so the curve shapes differ.",
      },
      {
        severity: "value",
        text: "His material: the GIF's x axis starts at a 'room wall', which his radiation-ball model (stasis-focus.js) does not have; the live x axis is radius ÷ outer edge from the centre (0) to the edge (1).",
      },
      {
        severity: "value",
        text: "His material: the GIF's 58 frames run focus ×1 … ×31 … ×10,000 … ×10^8.0 on an easing that is not in his material (no generator script; it fits no simple easing of focus or core density to the printed digits), so the live plots step through 25 of his solved balls picked by core density and do not hit the GIF's exact frames (e.g. ×31, ×25,890).",
      },
      {
        severity: "missing-feature",
        text: "The texts 'one over the fourth root of the focus. Exact.' and 'At focus ×10,000, the inner clock runs at one tenth of the edge rate.' are not printed.",
      },
      {
        severity: "missing-feature",
        text: "The title line 'Trapped waves settle so that energy × (clock rate)⁴ is the same everywhere.' is not printed.",
      },
    ],
    sources: [
      "lab/stasis-focus.js:48 stasisFocus.create({focus}, c, G): samples, edgeRate, mean, focusRatio",
      "lab/stasis-focus.js:14 stasisFocus.profile(rc): rs, rhos, edge, rc",
    ],
    plots: ["radiation-ball-balance", "radiation-ball-wave-energy"],
    status: "live",
  },
  {
    id: "three-sevenths.gif",
    kind: "gif",
    title: "Three-Sevenths Ceiling",
    where: "index.html:665",
    shows:
      "Compactness of the radiation ball (0 to 1) against focus on a log axis, 1 to 10^10 (ticks 1, 10^5, 10^10). A dot traces the curve, which overshoots, dips and settles on the dashed '3/7' line, under the red '1 = black hole' line. Readouts: 'Focus ×10^0.0 … ×10^8.7', 'Compactness 0.000 … 0.429'. Text: 'It settles at 3/7 ≈ 0.43, far below 1. Extra focus only deepens the room.' No controls.",
    live: "Compactness (0 to 1) against focus on a log axis, 1 to 10^10, with the '3/7' and '1 = black hole' lines and a dot moving along the curve, which is drawn behind it as it advances; the dot's label reads 'Focus ×10^x.x · Compactness 0.xxx'. A Resolution control.",
    differences: [
      { severity: "cosmetic", text: "The y axis has a label and ticks; the GIF's has none." },
      {
        severity: "value",
        text: "His material: the GIF's 59 frames advance the dot on an easing that is not in his material (×10^0.0, 0.0, 0.0, 0.1, … ×10^9.9, 10.0); the live dot steps through 206 of his solved points, the first at ×1.00 and then evenly in core density, so its focus at a given moment differs from the GIF's.",
      },
      {
        severity: "missing-feature",
        text: "The text 'It settles at 3/7 ≈ 0.43, far below 1. Extra focus only deepens the room.' and the caption 'Exact relativity for any radiation in balance, light included.' are not printed.",
      },
    ],
    sources: ["lab/stasis-focus.js:14 stasisFocus.profile(rc, h): rc, edge, mass"],
    plots: ["three-sevenths-compactness"],
    status: "live",
  },
  {
    id: "load-bearing-crystal.gif",
    kind: "gif",
    title: "Load-bearing crystal",
    where: "index.html:677",
    shows:
      "Two chambers drawn to scale, no axes: a faint ring for 'Waves alone, 31 km across · 2.5 Suns', and a filled ball that shrinks from that size to '80% waves + 20% load-bearing crystal, 1.6 km across · 0.17 Suns, about 19× smaller, 15× lighter'. Texts: 'Crystal stress: 90% of relativity's limit', 'Price: with the waves off, the room still runs 0.55 s/s', 'Exact relativity, 5 m room at 0.0086 s/s, minimum-weight walls'. No controls.",
    live: "The two chambers as circles to scale on km axes: 'Waves alone: 31 km across · 2.5 Suns' and '80% waves + 20% load-bearing crystal: 1.6 km across · 0.17 Suns, about 19× smaller, 15× lighter', with the crystal-stress and waves-off readouts in the label. No controls.",
    differences: [
      {
        severity: "missing-feature",
        text: "Still picture: the ball shrinking from one size to the other is not drawn (only the two solved chambers exist, nothing in between).",
      },
      { severity: "cosmetic", text: "The chambers are outlines, not a filled ball." },
      { severity: "cosmetic", text: "km axes with ticks are added; the GIF has none." },
      {
        severity: "missing-feature",
        text: "The caption 'Exact relativity, 5 m room at 0.0086 s/s, minimum-weight walls' is in the note, not on the plot.",
      },
    ],
    sources: [
      "research-archive/temporal-field-tests/temporal-field-lab/studies/stasis_envelope2.py:6 run(f, kappa, lam, s, target): Ro, M (run unmodified; output in app/src/research/visuals/data/g4-stasis-envelope.json)",
      "research-archive/temporal-field-tests/temporal-field-lab/studies/ground-truth.md:263 the comparison table",
      CD,
    ],
    plots: ["load-bearing-crystal-to-scale"],
    status: "live",
    reason:
      "The shrinking motion between the two sizes is not drawn: only the two solved chambers exist, with nothing computed in between.",
  },
  {
    id: "stasis-core.gif",
    kind: "gif",
    title: "Stasis Core",
    where: "index.html:686",
    shows:
      "A cartoon of the 10 m room: cyan room wall, violet glow of stored waves beyond it, a bobbing stick figure and a small ticking clock, beside a table: 'Radius 5 m', 'Clock, chamber full 0.0086 s/s', 'Force, anywhere in the room zero', 'Tide zero', 'Material inside the room vacuum', 'Wave leakage see room wall'. No axes, no controls.",
    live: "Clock rate (s/s, 0 to 1) against radius across the room with the chamber full: one flat value, 0.0086 s/s, from the centre to the room wall at 5 m ('the room wall · Radius 5 m'), and a dashed line 'stored waves beyond it' where his stored waves begin. A Resolution control.",
    differences: [
      {
        severity: "cosmetic",
        text: "A profile plot on radius and clock-rate axes instead of the room drawing: the room wall and the stored waves beyond it are dashed vertical lines, not a cyan circle and a violet glow.",
      },
      { severity: "missing-feature", text: "The stick figure and the ticking clock are not drawn." },
      {
        severity: "missing-feature",
        text: "The table rows 'Force, anywhere in the room: zero', 'Tide: zero', 'Material inside the room: vacuum' and 'Wave leakage: see room wall', and the texts 'No force means no weight…' and 'Every clock in the room, at the middle or by the wall, runs at the same rate: the inner wall’s.' are not printed; force and tide show only as the flat line.",
      },
    ],
    sources: [`${CC}:43 calmChamber.create('calm-all').rateAt(r, fill)`, CD],
    plots: ["stasis-core-flat-clock"],
    status: "live",
    reason:
      "The room drawing, figure and ticking clock are a cartoon and are left out; the plot shows the flat clock-rate profile that the zero-force statement rests on.",
  },
  {
    id: "room-wall.gif",
    kind: "gif",
    title: "Room wall",
    where: "index.html:697",
    shows:
      "Two panels, no units on the axes. Top: a cross-section with the room on the left, the 'room wall · ~50 layers' as rows of dots, and on the right the 'stored waves, 3.28 GHz here', a standing sine whose envelope dies away inside the wall. Bottom: 'wave swing, log scale: 25 e-folds', a straight line from 'target ≈ 10⁻¹⁶' at the room side up to 'swing 9.4 × 10⁻⁶' at the face. Text: 'A 2.3 m reflector', '320,000 chambers face the waves, at about 1% of full chamber size. Modeled wall mass: 522 Earths.' No controls.",
    live: "One plot, wave swing (log scale) against radius in metres across the wall, room on the left: the straight budget line from 'target ≈ 10⁻¹⁶' at 5 m to 'swing 9.4 × 10⁻⁶' at the face (7.28 m), 50 layer marks half a local wavelength apart, and the labels '25 e-folds', 'A 2.3 m reflector', '320,000 chambers face the waves', 'Modeled wall mass: 522 Earths', 'stored waves, 3.28 GHz here'. No controls.",
    differences: [
      {
        severity: "missing-feature",
        text: "The oscillating stored wave and its envelope dying away inside the wall are not drawn.",
      },
      {
        severity: "cosmetic",
        text: "The two panels are one plot: the layers are one row of 50 marks at the height of the face swing, not rows of dots in their own panel.",
      },
      { severity: "cosmetic", text: "The x axis is radius in metres with ticks; the GIF's is unmarked." },
      {
        severity: "cosmetic",
        text: "The swing axis has ticks over the whole range; the GIF labels only its two ends.",
      },
      {
        severity: "missing-feature",
        text: "'at about 1% of full chamber size' is not printed (the 4.61 m full size is a text literal, not data).",
      },
      { severity: "missing-feature", text: "The 'room' region is not shaded or labelled." },
    ],
    sources: [CD, "lab/model.js fieldLab.C"],
    plots: ["room-wall-shielding-budget"],
    status: "live",
    reason:
      "The oscillating stored wave and its decaying envelope inside the wall are not computed anywhere (his data holds the face swing and the e-fold budget only), so they are left out; the decay is drawn as the two-endpoint target.",
  },
  {
    id: "real-walls.gif",
    kind: "gif",
    title: "Walls",
    where: "index.html:708",
    shows:
      "A wave packet travelling inward along a log radius axis (ticks 10 m, 100 m, 1 km) from the outer wall (five dots) to the room wall (a band with dots, 'room' to its left); its wavelength shrinks and a readout above it climbs '50 MHz … 98 MHz … 427 MHz … 1.60 GHz'. Labels: 'room wall · 3.28 GHz, 320,000 units on the inner face', 'outer wall · 50 MHz, 1.5 million units, 3 m across', 'Modeled room wall: 2.3 m thick. Inner cells span 4.57 cm; outer cells span 3 m.' No value axis, no controls.",
    live: "Local wave frequency (MHz, log) against radius (m, log) between the two walls, with a marker running inward through the GIF's 67 frames on its easing, whose label at each frame is the GIF's readout ('50 MHz' … '3.25 GHz'), and dashed lines at the room wall and the outer wall carrying the GIF's wall labels and its caption. A Resolution control.",
    differences: [
      {
        severity: "missing-feature",
        text: "The travelling wave packet (its shape, shrinking wavelength and amplitude) is not drawn.",
      },
      {
        severity: "cosmetic",
        text: "The local frequency is drawn as a curve on a frequency axis; the GIF shows it only as the readout above the packet, which here rides on a marker on that curve.",
      },
      {
        severity: "cosmetic",
        text: "The walls are dashed vertical lines at their radii, not columns of dots and a shaded band.",
      },
      { severity: "missing-feature", text: "The 'room' region left of the room wall is not drawn." },
      {
        severity: "value",
        text: "His material: the GIF's radius axis gives no ends (ticks 10 m, 100 m, 1 km; it starts left of the room, about 4 m, and runs past the outer wall); the live axis spans his two walls, 7.28 m to 1.04 km.",
      },
    ],
    sources: [
      `${CC}:43 calmChamber.create('calm-all').rateAt(r, 1)`,
      "lab/calm-chamber-data.js:2 inventory.far_MHz, face_GHz, outer_MHz, face_chambers, outer_chambers, wall_thickness",
      "research-archive/temporal-field-tests/temporal-field-lab/studies/final_chamber2.py:5 local frequency = far frequency ÷ clock rate",
    ],
    plots: ["local-wave-frequency"],
    status: "live",
    reason:
      "The travelling packet (its shape, envelope, amplitude and speed) is not computed by his code and is left out; only the local frequency it reads out is plotted, with a marker sweeping along it.",
  },
  {
    id: "graded-temporal-crystal.gif",
    kind: "gif",
    title: "Graded crystal",
    where: "index.html:712",
    shows:
      "'Local frequency (log scale)' against position from 'Outer wall' (left) to 'Room face' (right), no ticks. A marker with a drop line sweeps along the curve; readouts '1042.58 m from center', '49.9 MHz locally', '300.10 cm per cell', '28.17 MHz far away', and a row of seven squares that shrink with the cell size. Caption: 'The curve uses the static lapse. Cell spacing is half the local wavelength. The drawing enlarges the cells.' No controls.",
    live: "Local frequency (MHz, log scale) against radius (m, log) on a reversed axis, outer wall left and room face right, with a marker and its drop line running continuously through the GIF's 57 frames from the outer wall to the room face; the marker's label reads 'x m from center · x MHz locally · x cm per cell · 28.17 MHz far away'. A Resolution control.",
    differences: [
      { severity: "cosmetic", text: "Both axes have ticks and units (m, MHz); the GIF's have none." },
      {
        severity: "missing-feature",
        text: "The row of seven squares that shrink with the cell size is not drawn.",
      },
      {
        severity: "missing-feature",
        text: "The caption 'The curve uses the static lapse. The row of cells shows the local sizing rule. Cell spacing is half the local wavelength. The drawing enlarges the cells.' is in the note, not on the plot.",
      },
    ],
    sources: [
      `${CC}:43 calmChamber.create('calm-all').rateAt(r, 1)`,
      "lab/calm-chamber-data.js:2 inventory.far_MHz, waves_start, outer_radius",
    ],
    plots: ["graded-crystal-cell-size"],
    status: "live",
    reason: "The row of seven shrinking squares (an enlarged drawing of the cells) is left out.",
  },
  {
    id: "outer-wall.gif",
    kind: "gif",
    title: "Outer wall",
    where: "index.html:723",
    shows:
      "Two wave-field panels, no axes. Left, 'One scaled Time Chamber': a plane wave passes one dot, which 'breathes with the wave and throws a little back in every direction'. Right, 'Wall units 3 m apart': three columns of seven dots; 'incoming + thrown back' in front, 'weaker transmission' behind, 'back layers catch what leaks through'. Header: '1.5 million Time Chambers on the outer boundary, at 50 MHz'. Caption: 'The outer-wall units are 3 m across.' No controls.",
    live: "Seven neighbouring wall units as dots to scale on metre axes, 3 m apart, labelled 'Wall units 3 m apart · 1.5 million Time Chambers on the outer boundary, at 50 MHz'. The two wave panels are his toolkit's one-reflector solve at the same 50 MHz and 3 m spacing (the plots of the temporal-reflector GIF, whose panels this GIF repeats): one chamber in a plane wave, and his three-layer sheet. One control on those: Resolution.",
    differences: [
      {
        severity: "cosmetic",
        text: "The wave panels are his toolkit's exact solve, not the GIF's drawing, so the patterns differ in detail; they are the same two plots as the temporal-reflector GIF's.",
      },
      {
        severity: "cosmetic",
        text: "The unit plot draws one column of seven units; the three columns are in the sheet plot (his toolkit's layers 3 m apart).",
      },
      { severity: "cosmetic", text: "Metre axes with ticks are added." },
      {
        severity: "missing-feature",
        text: "The caption 'The outer-wall units are 3 m across.' is not printed; the panel texts are the wave plots' labels.",
      },
    ],
    sources: [
      "lab/calm-chamber-data.js:2 inventory.outer_chambers, outer_MHz",
      "lab/model.js fieldLab.C",
      "lab/toolkit.js:232 reflectorScene.solve (the wave panels)",
    ],
    plots: ["outer-wall-units", "one-chamber-wave", "reflector-sheet-wave"],
    status: "live",
    reason:
      "Both wave-field panels (single-chamber scattering and the sheet's reflection) are a drawing: no function of his computes the field of a 3 m, 50 MHz sheet of scaled chambers, so they are left out. Drawn: the units at their spacing, with the chamber count and frequency from the inventory.",
  },
  {
    id: "stored-waves.gif",
    kind: "gif",
    title: "Stored waves",
    where: "index.html:733",
    shows:
      "Clock rate (0 to 1; ticks 0, 0.5, 1) against log radius, about 0.5 m to 3 km (ticks 1 m, 10 m, 100 m, 1 km), with shaded bands 'room' and 'crystal + waves'. Grey: 'waves off (crystal and walls only)'. The green curve sinks as the stored waves rise; readouts 'Waves stored 0 … 9,416 … 49,204 Earths' and 'Room clock 0.5517 … 0.0214 s/s'. Texts: 'The room is flat: one rate, no slope, no force.', '3 × 10⁴⁶ joules of temporal waves, 70% of the chamber's mass-energy, dig the well.' No controls.",
    live: "Clock rate (0 to 1) against log radius, 0.5 m to 3 km, the dashed 'waves off (crystal and walls only)' curve and the curve at the current fill, running continuously through the GIF's 51 frames on its easing; its label reads 'Waves stored N Earths · Room clock x s/s'. Dashed vertical lines labelled 'room' and 'crystal + waves' mark the band edges. A Resolution control.",
    differences: [
      {
        severity: "cosmetic",
        text: "The bands 'room' and 'crystal + waves' are dashed lines at their edges, not shaded regions.",
      },
      {
        severity: "missing-feature",
        text: "The texts 'The room is flat: one rate, no slope, no force.' and '3 × 10⁴⁶ joules of temporal waves, 70% of the chamber's mass-energy, dig the well. Exact relativity.' are not printed.",
      },
      {
        severity: "value",
        text: "His material: the GIF's 'Waves stored' counts differ from fill × his inventory.wave_earths (56,163.8) by up to 1.2 Earths (it prints 56,163 at full where his inventory rounds to 56,164); its room clock readouts match all 51 frames.",
      },
    ],
    sources: [`${CC}:43 calmChamber.create('calm-all').rateAt(r, fill)`, CD],
    plots: ["stored-waves-clock-profile"],
    status: "live",
  },
  {
    id: "fill-the-chamber.gif",
    kind: "gif",
    title: "Filling",
    where: "index.html:742",
    shows:
      "Left: a log-radius cutaway with the room and a stick figure, the cyan room-wall dots, crystal specks, yellow outer-wall dots, four of the eight violet laser beams on the diagonals, inward wave streaks and a field glow that brightens. Right: 'Lasers filling' progress bar, '0.0 … 6.0 s at 4 × 10⁴⁵ W (no loss)', 'Passenger's clock 0.5517 … 0.0336 s/s', '1 hour outside = 33 min … 121 s inside', 'Cavity rate in the static model. The transient still needs a solve.' No axes, no controls.",
    live: "Two plots running continuously through the GIF's 61 frames (fill k/60 at frame k). The passenger's clock (s/s, log) against far-away time over his fill, with a marker labelled 'x s at 4 × 10⁴⁵ W (no loss) · Passenger's clock x s/s · 1 hour outside = N min / N s inside' and a line where the lasers have filled it. And the log-radius cutaway as a map of his clock rate at each radius on a fixed 0 to 1 scale, with circles at the room, the room-wall face and the outer wall. A Resolution control on each.",
    differences: [
      {
        severity: "missing-feature",
        text: "The laser beams are not drawn (his model data holds no laser directions).",
      },
      {
        severity: "cosmetic",
        text: "The room-wall and outer-wall dots are circles at the wall face and the outer wall.",
      },
      {
        severity: "missing-feature",
        text: "The crystal specks, the stick figure and the inward wave streaks are not drawn.",
      },
      {
        severity: "cosmetic",
        text: "The field is his clock rate as a colour map over the whole square, out past the outer wall; the GIF's glow is a disc.",
      },
      {
        severity: "value",
        text: "His material: the GIF gives no log-radius map for its cutaway; the live map is log₁₀(1 + r / 1 m), labelled on its axes, so ring spacings can differ.",
      },
      {
        severity: "cosmetic",
        text: "The passenger's clock is also drawn as a curve against time on axes; the GIF gives it as a readout only, and its progress bar is the marker's position on the time axis.",
      },
      {
        severity: "value",
        text: "His material: the GIF prints its times as k/60 of 7.5 s (toolkit.js:121 'Ideal laser energy budget 7.5 s'); his inventory.fill_seconds is 7.54 s, so frames 45, 49, 53, 57 print 5.7, 6.2, 6.7, 7.2 s where the GIF prints 5.6, 6.1, 6.6, 7.1 s. The clock readouts match all 61 frames.",
      },
      {
        severity: "missing-feature",
        text: "The texts 'Cavity rate in the static model. The transient still needs a solve.' and 'Log-radius cutaway. Four of the eight inputs are visible in this plane.' are not printed.",
      },
    ],
    sources: [
      `${CC}:42 fillAt(t)`,
      `${CC}:43 rateAt(0, fill)`,
      "lab/calm-chamber-data.js:2 inventory.fill_seconds, power_W",
    ],
    plots: ["fill-the-chamber-clock", "fill-chamber-cutaway"],
    status: "live",
    reason:
      "The laser beams, their directions and the chamber dots are not in his model data (they exist only as the toolkit viewer's drawing) and are left out; the cutaway shows the computed clock-rate field and the three radii.",
  },
  {
    id: "self-stable-or-steered.gif",
    kind: "gif",
    title: "Holding steady",
    where: "index.html:752",
    shows:
      "Two cartoons: a ball settling back in a blue valley ('A restoring balance · nudge it: it settles back') and a ball held on a pink hill by a small corrective bar ('Can a controller hold it? 3.5 µs: flat-space radius ÷ c · control response illustrated'). No axes, no controls.",
    sources: ["lab/calm-chamber-data.js:2 inventory.outer_radius (÷ c = 3.478 µs, the only number shown)"],
    plots: [],
    status: "illustration-only",
    reason:
      "Nothing in his code or data computes the stability of the Time Stasis Chamber: the page says it needs a coupled calculation, and the valley, hill and ball motion are a schematic. The one number shown, 3.5 µs, is calmChamber.inventory.outer_radius ÷ c, a single value with nothing to plot. stasisFocus.create().stable and stasisShells.create().curvature are stability results for the radiation-ball and shell toy models, not this chamber, so they are not drawn in its place.",
  },
  {
    id: "time-stasis-chamber.gif",
    kind: "gif",
    title: "Time Stasis Chamber",
    where: "index.html:762",
    shows:
      "The log-radius cutaway built part by part, each legend entry lighting up in turn: 'The Stasis Core: the room, 5 m radius', 'The room wall: 2.3 m, 320,000 tiny chambers', 'Temporal Crystal: to 1.04 km, 870 million chambers', 'Outer wall: 1.5 million chambers, 50 MHz', 'Eight Temporal Lasers: four visible in this cutaway', 'Stored waves: 56,000 Earths of them'; then 'Passenger's clock 0.5517 … 0.0153 s/s' as the waves go in. Caption: 'Log radius. Static solution: 0.241 Suns, 2.09 km across, peak compactness 0.740.' No axes, no controls.",
    live: "The log-radius cutaway as a map of his clock rate at each radius on a fixed 0 to 1 scale, running continuously through the GIF's 44 frames: the room, room-wall and outer-wall circles appear in the GIF's order, then the chamber fills on the GIF's easing and holds full; the labels carry the GIF's legend numbers and 'Passenger's clock x s/s'. A Resolution control.",
    differences: [
      {
        severity: "missing-feature",
        text: "The build is partial: the three circles appear in the GIF's order, but the crystal specks, the laser beams, the stick figure and the wave streaks are not drawn, and the legend lines are not lit one by one.",
      },
      {
        severity: "missing-feature",
        text: "The legend line 'Eight Temporal Lasers: four visible in this cutaway' is not printed.",
      },
      {
        severity: "cosmetic",
        text: "The room-wall and outer-wall dots are circles at the wall face and the outer wall; the crystal's legend line sits on the wall-face circle.",
      },
      {
        severity: "cosmetic",
        text: "The stored waves show as his clock rate in colour over the whole square, out past the outer wall; the GIF's glow is a disc.",
      },
      {
        severity: "value",
        text: "His material: the GIF gives no log-radius map for its cutaway; the live map is log₁₀(1 + r / 1 m), labelled on its axes, so ring spacings can differ.",
      },
      { severity: "cosmetic", text: "Axes with ticks (in drawn log-radius units) are added." },
    ],
    sources: [`${CC}:39 calmChamber.create('calm-all').rateAt(r, fill), fillAt(t)`, CD],
    plots: ["chamber-cutaway-clock-rate"],
    status: "live",
    reason:
      "The chamber dots, crystal specks and the eight laser beams are the toolkit viewer's drawing (no chamber positions or laser directions exist in the model data) and are left out. Drawn: the three radii in the GIF's build order, the inventory numbers and the clock-rate field as it fills.",
  },
  {
    id: "calm-room-hour.gif",
    kind: "gif",
    title: "Calm-room hour",
    where: "index.html:772",
    shows:
      "Three clock dials with hands, 'Same scale on all three dials', over one hour on the distant clock: 'Distant clock 0.00 … 0.80 h', 'Waves off 0.00 … 26.48 min', 'Full static profile 0.00 … 24.74 s'. Caption: 'With the waves off, the walls and crystal still gravitate. The full static model gives 30.92 seconds per distant hour.' No axes, no controls.",
    live: "Time on each of the three clocks (s) against distant time T, 0 to 3600 s, on one linear scale, with a marker on each line running continuously through the GIF's 61 frames (T = k/60 h at frame k); the labels read 'Distant clock x h', 'Waves off x min', 'Full static profile x s · The full static model gives 30.92 seconds per distant hour'. No controls.",
    differences: [
      {
        severity: "cosmetic",
        text: "The three dial faces and their hands are three lines against distant time, with a dot on each for the current reading, on added axes in seconds.",
      },
      {
        severity: "missing-feature",
        text: "The text 'With the waves off, the walls and crystal still gravitate.' is not printed.",
      },
    ],
    sources: [`${CC}:43 calmChamber.create('calm-all').rateAt(0, 0) and rateAt(0, 1)`, CD],
    plots: ["calm-room-hour"],
    status: "live",
  },
];
