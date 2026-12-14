// Group g1: the first 13 GIFs of the explainer (index.html order), redrawn live. Every plotted number
// is a call of his fieldLab / orbitLab functions or a read of his ringExperiment / inspectionData files.

import type { Series } from "@/plot/contract";
import {
  type Any,
  detailed,
  grid,
  type LabGetter,
  lin,
  memo,
  type PageEval,
  type PlotDef,
  RESOLUTION,
} from "../plot-def";
import { magnetSeries } from "./magnet";
import type { Visual } from "./types";

const MODEL = "lab/model.js";
const RING_DATA = "research-archive/temporal-field-tests/magnetic-lattice/simulation-data.js";
const INSPECTION = "assets/sim/inspection-data.js";
const OL_PAGE = "research-archive/temporal-field-tests/orbital-levels/time_machine.html";
const TAU = 2 * Math.PI;
const NS_H = 3600e9; // fraction -> nanoseconds per distant hour
const US_H = 3600e6; // fraction -> microseconds per distant hour
/** Top of the lag map's colour scale; the values themselves are not clipped. */
export const CLIP = 2500;
/** Chamber scenes play slowed so one turn of his 2 Hz precession takes the GIFs' 4.8 s loop. */
export const SLOW = 0.5 / 4.8;
/** His GIFs' frame time; a few frames are held longer (`holds`). */
export const GIF_DT = 0.06;
/** Which of the GIF's n frames is on screen t seconds after play started (the loop repeats). */
export function gifFrame(t: number, n: number, holds: Record<number, number> = {}): number {
  const d = (k: number) => holds[k] ?? GIF_DT;
  let total = 0;
  for (let k = 0; k < n; k++) total += d(k);
  let u = ((t % total) + total) % total;
  for (let k = 0; k < n; k++) {
    u -= d(k);
    if (u < 0) return k;
  }
  return n - 1;
}
/**
 * The GIF's frame clock run continuously: exactly k at the start of frame k, held through a frame's
 * extra hold, then moving on to k + 1 over the last GIF_DT of the frame. `loop` scenes run on to n
 * (the same picture as 0); others stop on n − 1 for its whole frame, as the GIF does.
 */
export function gifClock(t: number, n: number, holds: Record<number, number> = {}, loop = true): number {
  const d = (k: number) => holds[k] ?? GIF_DT;
  let total = 0;
  for (let k = 0; k < n; k++) total += d(k);
  let u = t % total;
  if (u < 0) u += total;
  let start = 0;
  for (let k = 0; k < n; k++) {
    const dk = d(k);
    if (u < start + dk || k === n - 1) {
      if (k === n - 1 && !loop) return k;
      const move = Math.min(dk, GIF_DT);
      const pos = k + Math.min(1, Math.max(0, (u - start - (dk - move)) / move));
      const r = Math.round(pos);
      return Math.abs(pos - r) < 1e-9 ? r : pos;
    }
    start += dk;
  }
  return n - 1;
}
/** Contour levels of the GIF's lag map (ns/h), estimated where its unlabelled lines cross the axes. */
export const MAP_CONTOURS = [450, 635, 915, 1315];

// his vectors are plain arrays; Any keeps indexed reads unchecked
type V = Any;
const lab = (get: LabGetter) => get<Any>("fieldLab");
const pts = (label: string, ps: V[], extra: Partial<Series> = {}): Series =>
  ({
    kind: "points",
    label,
    x: ps.map((p) => p[0]),
    y: ps.map((p) => p[1]),
    z: ps.map((p) => p[2] ?? 0),
    ...extra,
  }) as Series;
const pts2 = (label: string, ps: V[], extra: Partial<Series> = {}): Series =>
  ({ kind: "points", label, x: ps.map((p) => p[0]), y: ps.map((p) => p[1]), ...extra }) as Series;
const path = (label: string, ps: V[], extra: Partial<Series> = {}): Series =>
  ({
    kind: "line",
    label,
    x: ps.map((p) => p[0]),
    y: ps.map((p) => p[1]),
    z: ps.map((p) => p[2] ?? 0),
    ...extra,
  }) as Series;
const path2 = (label: string, ps: V[], extra: Partial<Series> = {}): Series =>
  ({ kind: "line", label, x: ps.map((p) => p[0]), y: ps.map((p) => p[1]), ...extra }) as Series;
const circle = (r: number, z = 0, n = 121): V[] =>
  lin(0, TAU, n).map((a) => [r * Math.cos(a), r * Math.sin(a), z]);
const times = (v: V, k: number): V => v.map((c: number) => c * k);
const cube = (lim: number) => ({ range: [-lim, lim] as [number, number] });
const fmt = (v: number, d = 0) =>
  v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

// --- his configs ------------------------------------------------------------------------------

/** The benchmark planet mass his orbit GIFs use (7.615178607309e24 kg), read from his data file. */
const benchMass = (get: LabGetter): number => get<Any>("ringExperiment").latticeMassKg;
/** His Level 5 binary with his benchmark planet mass (a clone: configuration() returns a cached object). */
export const binary = (get: LabGetter) =>
  memo(get, "g1-c5", () => ({ ...lab(get).configuration(5, 0), m: benchMass(get) }));
/** His Level 6 ring (200 planets at the center) with his benchmark planet mass. */
export const ring200 = (get: LabGetter) =>
  memo(get, "g1-ring200", () => {
    const native = lab(get).configuration(6, 0);
    const M = benchMass(get);
    const k = native.primaryMass / native.m;
    return { c: { ...native, m: M, primaryMass: k * M }, k };
  });

const SUPERSCRIPT = "⁻⁰¹²³⁴⁵⁶⁷⁸⁹";
/** The number in his readout "1 − m×10ᵉ" (clock-compare.js scientific()). */
const ratioValue = (text: string): number => {
  const m = /([0-9.]+)×10([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)/.exec(text);
  if (!m) return Number.NaN;
  const exponent = [...(m[2] ?? "")].map((ch) => "-0123456789"[SUPERSCRIPT.indexOf(ch)]).join("");
  return Number(`${m[1]}e${exponent}`);
};
/**
 * His own Level 6 probe-clock readouts: each #clockProbe option is chosen on his page, he draws, and
 * his #clockRatio / #clockRate text is copied out (clockModel is private to orbital-levels.js).
 * usPerHour = 3600e6 × the four-digit fraction he prints. The page is put back as it was.
 */
export const level6Readouts = (get: LabGetter) =>
  memo(get, "g1-ol6", () => {
    const P = get<PageEval>(`page:${OL_PAGE}`);
    const raw: { id: string; ratio: string; rate: string }[] = JSON.parse(
      P<string>(`JSON.stringify((()=>{const el=id=>document.getElementById(id),lv=el('level'),sel=el('clockProbe'),prev=lv.value;
        lv.value='6';orbitalLevels.switchLevel(6);orbitalLevels.draw(6);
        const keep=sel.value,ids=[...sel.options].map(o=>o.value);
        const out=ids.map(id=>{sel.value=id;orbitalLevels.draw(6);return {id,ratio:el('clockRatio').textContent,rate:el('clockRate').textContent};});
        sel.value=keep;orbitalLevels.draw(6);lv.value=prev;lv.onchange();return out;})())`),
    );
    return Object.fromEntries(
      raw.map((q) => [q.id, { ...q, usPerHour: US_H * ratioValue(q.ratio) }]),
    ) as Record<string, { ratio: string; rate: string; usPerHour: number }>;
  });

/** His chamber at his research size (5) with his default pattern and precession. */
const chamber = (get: LabGetter, t: number): Any[] => lab(get).chamberLocal(t * SLOW, lab(get).research.s);
/**
 * The loop a part is on right now: with the orbit plane held where his model has it at this
 * instant, one turn about the part's own axis n (his .n). For an Orbit Magnet that is the circle of
 * radius .track in the plane normal to n; a heavy mass sits 54.7° off its pair's spin axis, so it
 * circles that axis on a ring offset from the center, and its partner on the mirrored ring.
 */
const orbitLoop = (q: Any, m: number): V[] => {
  const d = q.p[0] * q.n[0] + q.p[1] * q.n[1] + q.p[2] * q.n[2];
  const c = times(q.n, d);
  const a: V = [q.p[0] - c[0], q.p[1] - c[1], q.p[2] - c[2]];
  const b: V = [q.n[1] * a[2] - q.n[2] * a[1], q.n[2] * a[0] - q.n[0] * a[2], q.n[0] * a[1] - q.n[1] * a[0]];
  return lin(0, 2 * Math.PI, m).map((th) => {
    const co = Math.cos(th);
    const si = Math.sin(th);
    return [c[0] + a[0] * co + b[0] * si, c[1] + a[1] * co + b[1] * si, c[2] + a[2] * co + b[2] * si] as V;
  });
};
// His GIF's three part colors (pink central magnet, blue electromagnets, orange masses).
const HIS = { core: "#ff9a9f", magnet: "#76d2ff", body: "#ffc979" };
/**
 * A chamber magnet as he draws it (magnet.ts): his lab viewer's cylinder, radius = the part's .r (0.01 s for
 * the Core Magnet, √2·0.01 s for an Orbit Magnet), 0.02 s long. The stripe turns once per 2.4 s of display:
 * his model gives the axis, not a spin rate, so the turning stripe is a picture of spin, not a measured rate.
 */
const magnetOf = (get: LabGetter, part: Any, label: string, color: string) => ({
  label,
  p: part.p,
  n: part.n,
  r: part.r,
  half: 0.01 * lab(get).research.s,
  color,
});
const stripeTurns = (t: number) => t / 2.4;
// The other colours his GIFs use (sampled from assets/*.gif).
const GIF = {
  green: "#77ddbe",
  purple: "#d1aaff",
  sweep: "#446882",
  loop: "#44789b",
  ring: "#6ce3b4",
  sun: "#f7c57d",
  lilac: "#d8b4fd",
  cube: "#73a2c9",
  arm: "#6595c0",
  outer: "#7596c2",
  boundary: "#6185a4",
};

// The 12 edges of a cube as one stroke; corner index = 4·x + 2·y + z (his cubePlacements order).
const EDGE_PATH = [0, 4, 6, 2, 0, 1, 5, 4, 5, 7, 6, 7, 3, 2, 3, 1];

// --- binary wells -----------------------------------------------------------------------------

const lagAt = (get: LabGetter, c: Any, phase: number, x: number, y: number): number =>
  NS_H * lab(get).gravity(c, lab(get).snapshot(c, phase), x, y, 0);
/** Lag of a clock fixed at (x, 0) over one orbit of the binary (phase 0..2), n samples (201 at 1×). */
const orbitTrace = (get: LabGetter, x: number, n = 201) =>
  memo(get, `g1-trace-${x}-${n}`, () => {
    const f = lin(0, 1, n);
    const y = f.map((v) => lagAt(get, binary(get), 2 * v, x, 0));
    return { f, y, min: Math.min(...y), max: Math.max(...y) };
  });
/** His fixed outer clock: 90,000 km from the barycenter, in the orbit plane (reproduces 509 and 429 ns/h). */
export const PROBE_X = 9e7;

// --- ring data --------------------------------------------------------------------------------

const ringRun = (get: LabGetter, key: string): Any =>
  get<Any>("ringExperiment").smallerCases.find((c: Any) => c.key === key);
/** The run's state at orbit o, blended between the two frames around it (as his animation.js does). */
export function frameAt(run: Any, o: number) {
  const fr: Any[] = run.frames;
  const last = fr[fr.length - 1];
  if (o >= last.orbit)
    return {
      positions: last.positions as V[],
      errorPct: last.errorPct as number,
      orbit: last.orbit as number,
    };
  let lo = 0;
  let hi = fr.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (fr[mid].orbit <= o) lo = mid;
    else hi = mid;
  }
  const a = fr[lo];
  const b = fr[hi];
  const w = (o - a.orbit) / (b.orbit - a.orbit);
  const mix = (u: number, v: number) => u + (v - u) * w;
  return {
    positions: (a.positions as V[]).map((p, i) => [
      mix(p[0], b.positions[i][0]),
      mix(p[1], b.positions[i][1]),
    ]),
    errorPct: mix(a.errorPct, b.errorPct),
    orbit: o,
  };
}
/** magnetic-feedback.gif: 71 frames, frame k at orbit 18·k/70, the last held 0.6 s. */
const nudgeOrbit = (t: number) => (18 * gifClock(t, 71, { 70: 0.6 }, false)) / 70;
const pct = (v: number) => (v >= 10 ? v.toFixed(0) : v.toFixed(2));
function nudgeCard(get: LabGetter, key: string, name: string, t: number): Series[] {
  const E = get<Any>("ringExperiment");
  const run = ringRun(get, key);
  const f = frameAt(run, nudgeOrbit(t));
  const planets = f.positions.slice(0, E.bodyCount);
  const ended = f.orbit >= run.summary.endOrbits && run.contact;
  const orbits = ended ? `Two planets touch at ${f.orbit.toFixed(2)} orbits` : `Orbits ${f.orbit.toFixed(2)}`;
  return [
    path2(
      "Ring",
      memo(get, "g1-unit", () => circle(1)),
      { dashed: true },
    ),
    pts2("Each planet's assigned slot", E.nominal, { size: 7 }),
    path2("Links between neighbors", [...planets, planets[0]]),
    pts2(`${name} · Spacing error ${pct(f.errorPct)}% · ${orbits}`, planets, { size: 5 }),
    pts2("Central body", [f.positions[E.bodyCount]], { size: 9 }),
  ];
}

/** The feedback run turned back into the fixed (inertial) frame, as outside-field.js does, in meters. */
export function outsideScene(get: LabGetter, frame: { positions: V[]; orbit: number }) {
  const E = get<Any>("ringExperiment");
  const Rm = E.radiusKm * 1000;
  const a = frame.orbit * ringRun(get, "ideal").rotation * lab(get).TAU;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return {
    bodies: frame.positions.map(([x, y], i) => ({
      p: [(x * c - y * s) * Rm, (x * s + y * c) * Rm, 0],
      m: (i < E.bodyCount ? 1 : E.centralMassRatio) * E.latticeMassKg,
      r: (i < E.bodyCount ? E.latticeRadiusFraction : E.centralRadiusFraction) * Rm,
    })),
  };
}
const heldLag = (get: LabGetter, frame: { positions: V[]; orbit: number }, position: number): number =>
  lab(get).gravity(
    { kind: "ring" },
    outsideScene(get, frame),
    position * get<Any>("ringExperiment").radiusKm * 1000,
    0,
    0,
  );
/** Lag (fraction) of the held clock at every stored frame of the feedback run. */
const heldTrace = (get: LabGetter, position: number) =>
  memo(get, `g1-held-${position}`, () => {
    const frames: Any[] = ringRun(get, "ideal").frames;
    const lag = frames.map((f) => heldLag(get, f, position));
    return {
      orbit: frames.map((f) => f.orbit as number),
      lag,
      mean: lag.reduce((a, b) => a + b, 0) / lag.length,
      min: Math.min(...lag),
      max: Math.max(...lag),
    };
  });
/** Lag of the held clock along the run, at 192 blended frames per orbit at 1× (his stored frames are 48). */
const heldFine = (get: LabGetter, position: number, n = 18 * 192 + 1) =>
  memo(get, `g1-heldfine-${position}-${n}`, () => {
    const run = ringRun(get, "ideal");
    const orbit = lin(0, 18, n);
    return { orbit, lag: orbit.map((o) => heldLag(get, frameAt(run, o), position)) };
  });
/** exterior-clocks.gif: 80 frames, frame k at orbit 18·k/79. */
const heldOrbit = (t: number) => (18 * gifClock(t, 80, {}, false)) / 79;
/** His held clock: twice the ring radius (600,000 km). */
export const HELD_AT = 2;

const MBH = 1.98847e40; // sets kerr's time unit only
/** The GIF's example orbit: 4 horizon radii = 8 GM/c² (his kerr's radius unit). */
const BH_ORBIT = 8;
/** Horizon radius of a nonspinning hole in GM/c² (his kerr returns null at or inside it). */
const HORIZON = 2;
const DIAL_X = 1.2;
export const defs: PlotDef[] = [
  // central-magnet.gif
  {
    id: "core-magnet-axes",
    title: "Start with the Core Magnet",
    topics: ["breathing-chamber", "magnetic-sources"],
    source: { file: MODEL, lines: [43, 58] },
    calls:
      "fieldLab.chamberLocal(t, 5)[6] (.n, .p); fieldLab.chamberFrame(t, 5)([0, 0, 1]); sweep: fieldLab.chamberLocal(t + 0.5, 5, research.pattern, h)[6].n for h from 0 to 1/(t + 0.5), at 72·detail + 1 values of h",
    params: [RESOLUTION],
    dims: 3,
    animate: true,
    axes: {
      x: { label: "x", unit: "m", ...cube(0.5) },
      y: { label: "y", unit: "m", ...cube(0.5) },
      z: { label: "z", unit: "m", ...cube(0.5) },
    },
    note: "The white stripe shows the magnet spinning. The tilted spin axis also sweeps around the blue chamber axis. chamberLocal returns the parts after the whole-chamber turn Q, so the chamber axis is drawn as Q applied to z (his chamberFrame), and the spin axis stays 45° from it. The sweep is the cone of his central axis around that chamber axis at the current Q: chamberLocal with its precessionHz argument stepped through one turn, at t + 0.5 s (Q repeats every 0.5 s at size 5). Axes drawn 0.4 m long each way so they can be seen. Slowed so that one turn of his 2 Hz plays in 4.8 s, the GIF's loop.",
    series: (get, p, t) => {
      const tau = t * SLOW;
      const core = chamber(get, t)[6];
      const axis: V = lab(get).chamberFrame(tau, lab(get).research.s)([0, 0, 1]);
      const L = 0.4;
      const later = tau + 0.5;
      const cone = lin(0, 1 / later, detailed(p, 73)).map((h) =>
        times(lab(get).chamberLocal(later, lab(get).research.s, lab(get).research.pattern, h)[6].n, L),
      );
      return [
        path("Chamber axis", [times(axis, -L), times(axis, L)], { color: HIS.magnet }),
        path("Spin axis of the magnet", [times(core.n, -L), times(core.n, L)], { color: HIS.core }),
        path("Sweep of the tilted spin axis", cone, { color: GIF.sweep }),
        ...magnetSeries([magnetOf(get, core, "Core Magnet", HIS.core)], stripeTurns(t)),
      ];
    },
  },
  // outer-electromagnets.gif
  {
    id: "orbit-magnets-paths",
    title: "Give it three Orbit Magnets",
    topics: ["breathing-chamber", "magnetic-sources"],
    source: { file: MODEL, lines: [43, 66] },
    calls: "fieldLab.chamberLocal(t, 5)[6..9] (.p, .n, .plane), each loop at 96·detail + 1 points",
    params: [RESOLUTION],
    dims: 3,
    animate: true,
    axes: {
      x: { label: "x", unit: "m", ...cube(1) },
      y: { label: "y", unit: "m", ...cube(1) },
      z: { label: "z", unit: "m", ...cube(1) },
    },
    note: "Each goes around the center as it spins. Each orbit plane can turn on two axes. Each loop is the magnet's orbit right now: the circle of radius .track in the plane normal to its .n, which turns as the plane turns. Every magnet is the same striped cylinder as in “Start with the Core Magnet” (his lab viewer's: radius .r, 0.02 s long, along .n). Slowed so that one turn of his 2 Hz precession plays in 4.8 s, the GIF's loop.",
    series: (get, p, t) => {
      const parts = chamber(get, t);
      const names = ["XY", "YZ", "ZX"];
      const colors = [HIS.magnet, GIF.green, GIF.purple];
      const m97 = detailed(p, 97);
      const out: Series[] = [];
      const magnets = [magnetOf(get, parts[6], "Core Magnet", HIS.core)];
      for (const i of [7, 8, 9]) {
        const m = parts[i];
        const name = names[m.plane];
        const color = colors[m.plane] as string;
        out.push(path(`${name} orbit`, orbitLoop(m, m97), { color }));
        magnets.push(magnetOf(get, m, `${name} electromagnet`, color));
      }
      out.push(...magnetSeries(magnets, stripeTurns(t)));
      return out;
    },
  },
  // 01-chamber.gif
  {
    id: "time-chamber-ten-parts",
    title: "Inside one Time Chamber",
    topics: ["time-chamber"],
    source: { file: MODEL, lines: [43, 66] },
    calls: "fieldLab.chamberLocal(t, 5), each loop at 96·detail + 1 points",
    params: [RESOLUTION],
    dims: 3,
    animate: true,
    axes: {
      x: { label: "x", unit: "m", ...cube(2.4) },
      y: { label: "y", unit: "m", ...cube(2.4) },
      z: { label: "z", unit: "m", ...cube(2.4) },
    },
    note: "Ten moving parts. Each body can spin about two axes. The outer bodies also travel on orbit planes that can turn. Motion shown schematically (the GIF). Each loop is the orbit that part is on right now: one turn about its own axis (his .n) with the orbit plane where chamberLocal has it at this instant, so the loops stay closed and turn with their planes. A heavy mass sits 54.7° off its pair's spin axis, so each mass has its own loop and its partner the mirrored one. Slowed so that one turn of his 2 Hz precession plays in 4.8 s, the GIF's loop. Dot sizes are not to scale.",
    series: (get, p, t) => {
      const parts = chamber(get, t);
      const of = (type: string) => parts.filter((q) => q.type === type);
      const m97 = detailed(p, 97);
      const out: Series[] = [];
      parts.forEach((q) => {
        if (q.type === "body")
          out.push(path(`Heavy mass pair ${q.pair + 1} orbit`, orbitLoop(q, m97), { color: HIS.body }));
        if (q.type === "magnet")
          out.push(path(`Electromagnet ${q.plane + 1} orbit`, orbitLoop(q, m97), { color: GIF.loop }));
      });
      // the magnets as the same striped cylinders as in the first two steps
      out.push(
        ...magnetSeries(
          [
            ...of("core").map((q) => magnetOf(get, q, `${of("core").length} central magnet`, HIS.core)),
            ...of("magnet").map((q) => magnetOf(get, q, `Outer electromagnet ${q.plane + 1}`, HIS.magnet)),
          ],
          stripeTurns(t),
        ),
        pts(
          `${of("body").length} heavy masses`,
          of("body").map((q) => q.p),
          { size: 9, color: HIS.body },
        ),
      );
      return out;
    },
  },
  // chamber-network.gif, left panel
  {
    id: "time-cube-corners",
    title: "Build a Time Cube · one cube",
    topics: ["time-cube"],
    source: { file: MODEL, lines: [131, 137] },
    calls: "fieldLab.cubePlacements(t).map(p => p.c)",
    dims: 3,
    animate: true,
    axes: {
      x: { label: "x", unit: "m", ...cube(5) },
      y: { label: "y", unit: "m", ...cube(5) },
      z: { label: "z", unit: "m", ...cube(5) },
    },
    note: "His cube breathes (fieldLab.breathing inside cubePlacements), so it is not the rigid equal-edge cube the GIF turns. Played at his clock (one breath every 5 s).",
    series: (get, _p, t) => {
      const c: V[] = lab(get)
        .cubePlacements(t)
        .map((q: Any) => q.c);
      return [
        path(
          "One cube",
          EDGE_PATH.map((k) => c[k]),
          { color: HIS.magnet },
        ),
        pts("A chamber at each corner", c, { size: 8, color: HIS.magnet }),
      ];
    },
  },
  // chamber-network.gif, right panel
  {
    id: "six-cube-network",
    title: "Build a Time Cube · six-cube network",
    topics: ["time-cube"],
    source: { file: MODEL, lines: [143, 160] },
    calls: "fieldLab.placements({level: 3, layout: 'research'}, t)",
    dims: 3,
    animate: true,
    axes: {
      x: { label: "x", unit: "m", ...cube(17) },
      y: { label: "y", unit: "m", ...cube(17) },
      z: { label: "z", unit: "m", ...cube(17) },
    },
    note: "This is his 'research' layout (6 cubes); his current default Level 3 is the 56-cube diamond network. Lines from the center run to each cube's center, the mean of its 8 chamber centers. Played at his clock.",
    series: (get, _p, t) => {
      const all: Any[] = lab(get).placements({ level: 3, layout: "research" }, t);
      const ids = [...new Set(all.map((q) => q.cube as number))];
      const out: Series[] = [];
      const arms: V[] = [[0, 0, 0]];
      const cubes = ids.map((id) => {
        const c: V[] = all.filter((q) => q.cube === id).map((q) => q.c);
        return { id, c, mid: [0, 1, 2].map((k) => c.reduce((s, v) => s + v[k], 0) / c.length) as V };
      });
      // the GIF draws the cube out along +x in orange
      const lit = cubes.reduce((a, b) => (b.mid[0] > a.mid[0] ? b : a)).id;
      for (const { id, c, mid } of cubes) {
        out.push(
          path(
            `Cube ${id + 1}`,
            EDGE_PATH.map((k) => c[k]),
            { color: id === lit ? HIS.body : GIF.cube },
          ),
        );
        arms.push(mid, [0, 0, 0]);
      }
      out.push(path("One cube on each side of the center", arms, { color: GIF.arm }));
      out.push(
        pts(
          "A chamber at each corner",
          all.map((q) => q.c),
          { size: 5, color: HIS.magnet },
        ),
      );
      return out;
    },
  },
  // 02-layered-lattice.gif, right panel
  {
    id: "layered-lattice-cutaway",
    title: "Build a Time Planet · layered lattice cutaway",
    topics: ["time-planet"],
    source: { file: INSPECTION, lines: [1, 1] },
    calls: "inspectionData.sites, inspectionData.inner, inspectionData.boundary",
    extraScripts: [INSPECTION],
    dims: 3,
    axes: {
      x: { label: "x", unit: "m", ...cube(6.6e6) },
      y: { label: "y", unit: "m", ...cube(6.6e6) },
      z: { label: "z", unit: "m", ...cube(6.6e6) },
    },
    note: "A site can hold one chamber or a network of 6 cubes × 8 chambers. inspectionData.sites is his 390-site display sample of the lattice, not the full site count. The two circles are his cavity radius and his band boundary.",
    series: (get) => {
      const I = get<Any>("inspectionData");
      const inner: V[] = I.sites.filter((s: Any) => s.inner).map((s: Any) => s.p);
      const outer: V[] = I.sites.filter((s: Any) => !s.inner).map((s: Any) => s.p);
      return [
        pts("Inner band", inner, { size: 4, color: HIS.magnet }),
        pts("Outer band", outer, { size: 4, color: GIF.outer }),
        path("Cavity", circle(I.inner), { color: GIF.green }),
        path("Band boundary", circle(I.boundary), { color: GIF.boundary }),
      ];
    },
  },
  // temporal-well.gif
  {
    id: "moving-temporal-wells",
    title: "Moving temporal wells",
    topics: ["wells-and-waves", "time-pair"],
    source: { file: MODEL, lines: [291, 315] },
    calls:
      "3600e9 · fieldLab.gravity(c5, fieldLab.snapshot(c5, phase), x, y, 0), c5 = {...fieldLab.configuration(5, 0), m: ringExperiment.latticeMassKg}; fixed clocks at (0, 0) and (9e7, 0), on a (96·detail + 1) × (64·detail + 1) grid",
    params: [RESOLUTION],
    extraScripts: [RING_DATA],
    dims: 3,
    animate: true,
    axes: {
      x: { label: "x", sym: "r", unit: "m", ...cube(1.2e8) },
      y: { label: "y", sym: "r", unit: "m", ...cube(1.2e8) },
      z: { label: "−clock lag (nanoseconds per distant hour)", sym: "Lam" },
    },
    note: "Deeper on the surface means more time lost per hour. Two fixed probes sample different parts of the field. The central reading stays constant. c5 is his Level 5 binary (two planets, 30,000 km from the barycenter each) with the planet mass his orbit benchmarks use, ringExperiment.latticeMassKg = 7.615e24 kg; that reproduces the GIF's 1,357 and 509 to 429 ns/h (his native lattice mass gives 1,027 and 385 to 325). The outer clock sits 90,000 km out, the place that reproduces 509 and 429. ns/h is his fractional lag × 3600e9; inside a planet it reaches about 4,800. One orbit in the GIF's 80 frames of 0.06 s, played continuously: phase = 2 × (frames elapsed) / 80. Each clock is drawn at zero lag with a stem down to its value on the surface.",
    series: (get, p, t) => {
      const L = lab(get);
      const c5 = binary(get);
      const phase = (2 * gifClock(t, 80)) / 80;
      const nx = detailed(p, 97);
      const ny = detailed(p, 65);
      const scene = L.snapshot(c5, phase);
      const xl: [number, number] = [-1.2e8, 1.2e8];
      const yl: [number, number] = [-0.8e8, 0.8e8];
      const lag = (x: number, y: number) => NS_H * L.gravity(c5, scene, x, y, 0);
      const center = lag(0, 0);
      const outer = lag(PROBE_X, 0);
      const stem = (label: string, x: number, v: number, color: string) =>
        path(
          label,
          [
            [x, 0, 0],
            [x, 0, -v],
          ],
          { color },
        );
      const clock = (label: string, x: number, v: number, color: string) =>
        pts(
          label,
          [
            [x, 0, 0],
            [x, 0, -v],
          ],
          { size: 7, color },
        );
      return [
        {
          kind: "surface",
          sym: "Lam",
          label: "Clock rates in a fixed view",
          nx,
          ny,
          x: xl,
          y: yl,
          z: grid(xl, yl, nx, ny, (x, y) => -lag(x, y)),
          colormap: "magma",
        },
        path(
          "Orbit",
          memo(get, "g1-orbit5", () => circle(c5.r)),
          { color: GIF.purple },
        ),
        pts(
          "Orbiting lattices",
          scene.bodies.map((b: Any) => b.p),
          { size: 9, color: GIF.green },
        ),
        stem("Barycenter stem", 0, center, GIF.green),
        clock(`Fixed barycenter ${fmt(center)} ns/h`, 0, center, GIF.green),
        stem("Outer clock stem", PROBE_X, outer, GIF.purple),
        clock(`Fixed outer clock ${fmt(outer)} ns/h`, PROBE_X, outer, GIF.purple),
      ];
    },
  },
  // temporal-rate-wave.gif, right panel
  {
    id: "well-passes-clock-trace",
    title: "A well moves past a clock · delay relative to a distant clock",
    topics: ["wells-and-waves", "time-pair"],
    source: { file: MODEL, lines: [291, 315] },
    calls:
      "3600e9 · fieldLab.gravity(c5, fieldLab.snapshot(c5, 2·fraction), 9e7, 0, 0), c5 = {...fieldLab.configuration(5, 0), m: ringExperiment.latticeMassKg}, at 200·detail + 1 fractions",
    params: [RESOLUTION],
    extraScripts: [RING_DATA],
    animate: true,
    axes: {
      x: { label: "Fraction of a binary orbit", range: [0, 1] },
      y: { label: "Nanoseconds of lag per distant hour", sym: "Lam", range: [420, 520] },
    },
    note: "The marked clock lags most when either Time Planet passes close by. Same c5 and the same fixed clock, 90,000 km out, as Moving temporal wells. One orbit in the GIF's 90 frames of 0.06 s, played continuously.",
    series: (get, p, t) => {
      const tr = orbitTrace(get, PROBE_X, detailed(p, 201));
      const f = gifClock(t, 90) / 90;
      const now = lagAt(get, binary(get), 2 * f, PROBE_X, 0);
      const n = tr.f.findIndex((v) => v > f);
      const k = n < 0 ? tr.f.length : n;
      return [
        { kind: "line", label: "Lag over one orbit", x: tr.f, y: tr.y, dashed: true },
        {
          kind: "line",
          sym: "Lam",
          label: "Lag so far this orbit",
          x: [...tr.f.slice(0, k), f],
          y: [...tr.y.slice(0, k), now],
        },
        { kind: "line", label: "Marker", x: [f, f], y: [420, now] },
        { kind: "points", label: `Fixed clock ${fmt(now)} ns/h`, x: [f], y: [now], size: 7 },
      ];
    },
  },
  // temporal-rate-wave.gif, left panel
  {
    id: "well-passes-clock-map",
    title: "A well moves past a clock · clock held in one place",
    topics: ["wells-and-waves", "time-pair"],
    source: { file: MODEL, lines: [291, 315] },
    calls:
      "3600e9 · fieldLab.gravity(c5, fieldLab.snapshot(c5, 2·fraction), x, y, 0), c5 = {...fieldLab.configuration(5, 0), m: ringExperiment.latticeMassKg}, on a (120·detail + 1)² grid",
    params: [RESOLUTION],
    extraScripts: [RING_DATA],
    animate: true,
    axes: {
      x: { label: "x", sym: "r", unit: "m", ...cube(1.2e8) },
      y: { label: "y", sym: "r", unit: "m", ...cube(1.2e8) },
    },
    note: "Top view. Contour lines at 450, 635, 915 and 1,315 ns/h: the GIF's lines carry no values, so these levels were estimated from where its lines cross the axes in its first frame. The colour scale under them runs to 2,500 ns/h. The fixed clock is 90,000 km out. One orbit in the GIF's 90 frames of 0.06 s, played continuously.",
    series: (get, p, t) => {
      const L = lab(get);
      const c5 = binary(get);
      const scene = L.snapshot(c5, (2 * gifClock(t, 90)) / 90);
      const lim: [number, number] = [-1.2e8, 1.2e8];
      const n = detailed(p, 121);
      return [
        {
          kind: "heatmap",
          sym: "Lam",
          label: "Clock lag (ns per distant hour)",
          nx: n,
          ny: n,
          x: lim,
          y: lim,
          v: grid(lim, lim, n, n, (x, y) => NS_H * L.gravity(c5, scene, x, y, 0)),
          range: [0, CLIP],
          contours: MAP_CONTOURS,
        },
        pts2(
          "Orbiting lattices",
          scene.bodies.map((b: Any) => b.p),
          { size: 8, color: GIF.green },
        ),
        pts2("Barycenter", [[0, 0]], { size: 4 }),
        pts2("Fixed clock", [[PROBE_X, 0]], { size: 7, color: GIF.purple }),
      ];
    },
  },
  // 04-wells-and-waves.gif, left panel
  {
    id: "binary-potential-wells",
    title: "Two things a timing experiment can see · binary gravitational potential",
    topics: ["wells-and-waves"],
    source: { file: MODEL, lines: [291, 315] },
    calls:
      "3600e9 · fieldLab.gravity(cfg, fieldLab.snapshot(cfg, phase), x, y, 0), cfg = fieldLab.configuration(5, 0), on a (80·detail + 1)² grid",
    params: [RESOLUTION],
    dims: 3,
    animate: true,
    axes: {
      x: { label: "x", sym: "r", unit: "m", ...cube(7e7) },
      y: { label: "y", sym: "r", unit: "m", ...cube(7e7) },
      z: { label: "−potential, as clock lag (ns per distant hour)", sym: "Lam" },
    },
    note: "Lower on the mesh means deeper potential. Vertical depth represents a value. The height and the shape change are exaggerated in the GIF to make both patterns visible; here the depth is his value. This is his Level 5 binary exactly as fieldLab builds it (lattice mass 5.76e24 kg); the GIF prints no numbers for this panel. One orbit in the GIF's 70 frames of 0.06 s, played continuously.",
    series: (get, p, t) => {
      const L = lab(get);
      const cfg = L.configuration(5, 0);
      const scene = L.snapshot(cfg, (2 * gifClock(t, 70)) / 70);
      const lim: [number, number] = [-7e7, 7e7];
      const n = detailed(p, 81);
      const lag = (x: number, y: number) => NS_H * L.gravity(cfg, scene, x, y, 0);
      const bodies: V[] = scene.bodies.map((b: Any) => b.p);
      const out: Series[] = [
        {
          kind: "surface",
          sym: "Lam",
          label: "Binary gravitational potential",
          nx: n,
          ny: n,
          x: lim,
          y: lim,
          z: grid(lim, lim, n, n, (x, y) => -lag(x, y)),
          colormap: "inferno",
        },
        pts("The two bodies", bodies, { size: 9, color: HIS.body }),
      ];
      bodies.forEach((b, i) => {
        out.push(
          path(
            `Stem ${i + 1}`,
            [
              [b[0], b[1], 0],
              [b[0], b[1], -lag(b[0], b[1])],
            ],
            { color: HIS.body },
          ),
        );
      });
      return out;
    },
  },
  // 03-orbital-balance.gif, left panel
  {
    id: "binary-orbit-balance",
    title: "Two different orbits · Time Planet binary",
    topics: ["black-hole-clocks", "time-pair"],
    source: { file: MODEL, lines: [239, 247] },
    calls: "fieldLab.snapshot(cfg, phase).bodies, cfg.r, cfg = fieldLab.configuration(5, 0)",
    animate: true,
    axes: {
      x: { label: "x", sym: "r", unit: "m", ...cube(4.5e7) },
      y: { label: "y", sym: "r", unit: "m", ...cube(4.5e7) },
    },
    note: "Sideways motion keeps the fall in orbit. Arrows point from each lattice toward the barycenter and are drawn 10,000 km long (a direction, not a size). One orbit in the GIF's 80 frames of 0.06 s, played continuously.",
    series: (get, _p, t) => {
      const L = lab(get);
      const cfg = L.configuration(5, 0);
      const bodies: V[] = L.snapshot(cfg, (2 * gifClock(t, 80)) / 80).bodies.map((b: Any) => b.p);
      const origins = new Float32Array(bodies.flatMap((b) => [b[0], b[1]]));
      const dirs = new Float32Array(bodies.flatMap((b) => [(-b[0] / cfg.r) * 1e7, (-b[1] / cfg.r) * 1e7]));
      return [
        path2(
          "Shared orbit",
          memo(get, "g1-orbit5n", () => circle(cfg.r)),
        ),
        pts2("Two spherical-average lattices", bodies, { size: 9 }),
        pts2("Shared barycenter", [[0, 0]], { size: 5 }),
        { kind: "vectors", label: "Inward pull", origins, dirs },
      ];
    },
  },
  // 03-orbital-balance.gif, right panel
  {
    id: "black-hole-clock-orbit",
    title: "Two different orbits · ideal black-hole comparison",
    topics: ["black-hole-clocks"],
    source: { file: "lab/orbit-model.js", lines: [26, 80] },
    calls:
      "orbitLab.kerr(8, 0, 0, 1.98847e40).position(time), .cycle; orbitLab.kerr(r, 0, 0, 1.98847e40).stable",
    animate: true,
    axes: {
      x: { label: "x (horizon radii)", sym: "r", ...cube(4.6) },
      y: { label: "y (horizon radii)", sym: "r", ...cube(4.6) },
    },
    note: "One small clock, nonspinning hole. Lengths are in horizon radii: his kerr takes GM/c² and returns null at or inside 2 GM/c² for spin 0 (orbit-model.js:28), so 8 GM/c² is the GIF's orbit at 4. The stability boundary is found by scanning his kerr(r, 0, 0).stable. One orbit in the GIF's 80 frames of 0.06 s, played continuously. The clock example leaves its own gravity out. A full array around a hole needs a stability calculation.",
    series: (get, _p, t) => {
      const O = get<Any>("orbitLab");
      const k = O.kerr(BH_ORBIT, 0, 0, MBH);
      const edge = memo(
        get,
        "g1-isco",
        () => lin(5, 8, 301).find((r) => O.kerr(r, 0, 0, MBH)?.stable) ?? Number.NaN,
      );
      const at: V = k.position((gifClock(t, 80) / 80) * k.cycle);
      const R = BH_ORBIT / HORIZON;
      return [
        path2(
          "Event horizon at 1 horizon radius",
          memo(get, "g1-hor", () => circle(1)),
        ),
        path2(`Stability boundary at ${+(edge / HORIZON).toFixed(2)}`, circle(edge / HORIZON)),
        path2(`Example clock orbit at ${+R.toFixed(2)}`, circle(R)),
        pts2("Clock", [[R * at[0], R * at[1]]], { size: 7 }),
      ];
    },
  },
  // 05-clock-perspectives.gif
  {
    id: "two-clocks-same-trip",
    title: "Two clocks after the same trip",
    topics: ["black-hole-clocks"],
    source: { file: "lab/orbit-model.js", lines: [26, 80] },
    calls: "distant seconds × (1 − orbitLab.kerr(8, 0, 0, 1.98847e40).meanLoss)",
    animate: true,
    axes: { x: { label: "", ...cube(2.4) }, y: { label: "", ...cube(2.4) } },
    note: "Each clock ticks normally in its own frame. Left dial: the distant reference clock, far from the black hole. Right dial: the clock carried by the traveler on a circular orbit at 4 horizon radii (8 GM/c²); its elapsed time is the distant time × (1 − meanLoss): 10 s against 7.91 s. One turn of a hand is 10 s, as in the GIF. Timed as the GIF: frame k of 90 shows 10·k/89 distant seconds, frames of 0.06 s, the first held 0.65 s and the last 1.35 s; the hands sweep continuously between frames.",
    series: (get, _p, t) => {
      const k = get<Any>("orbitLab").kerr(BH_ORBIT, 0, 0, MBH);
      const far = (10 * gifClock(t, 90, { 0: 0.65, 89: 1.35 }, false)) / 89;
      const carried = far * (1 - k.meanLoss);
      const dial = (cx: number, face: string, name: string, tau: number): Series[] => {
        const a = (TAU * tau) / 10;
        return [
          path2(
            face,
            circle(1).map((q) => [q[0] + cx, q[1]]),
          ),
          path2(`${name} ${tau.toFixed(2)} s elapsed on this clock`, [
            [cx, 0],
            [cx + 0.8 * Math.sin(a), 0.8 * Math.cos(a)],
          ]),
        ];
      };
      const ticks = [-DIAL_X, DIAL_X].flatMap((cx) =>
        lin(0, TAU, 13)
          .slice(0, 12)
          .map((a) => [cx + 0.9 * Math.sin(a), 0.9 * Math.cos(a)]),
      );
      return [
        ...dial(-DIAL_X, "Far from the black hole", "Distant reference clock", far),
        ...dial(DIAL_X, "Circular orbit at 4 horizon radii", "Clock carried by the traveler", carried),
        pts2("Dial marks", ticks, { size: 2 }),
      ];
    },
  },
  // magnetic-feedback.gif, left card
  {
    id: "ring-nudge-gravity-alone",
    title: "The seven-planet ring after a nudge · gravity alone",
    topics: ["time-ring"],
    source: { file: RING_DATA, lines: [1, 1] },
    calls:
      "ringExperiment.smallerCases['gravity'].frames[i] (.positions, .errorPct, .orbit), ringExperiment.nominal",
    extraScripts: [RING_DATA],
    animate: true,
    axes: { x: { label: "x (ring radii)", ...cube(1.45) }, y: { label: "y (ring radii)", ...cube(1.45) } },
    note: "His stored run (simulate.py) of the 136:1 ring after a 30 km nudge, in the frame turning with the ring. Jupiter-scale magnets follow the same path. Frames between his 48 per orbit are blended linearly, as his animation.js does. The run ends when two planets touch, at 14.17 orbits. Hollow circles in the GIF are each planet's assigned slot. Planet sizes are enlarged so you can see them. Timed as the GIF: 71 frames of 0.06 s, frame k at orbit 18·k/70, the last held 0.6 s, played continuously between frames.",
    series: (get, _p, t) => nudgeCard(get, "gravity", "Gravity alone", t),
  },
  // magnetic-feedback.gif, right card
  {
    id: "ring-nudge-magnetic-feedback",
    title: "The seven-planet ring after a nudge · idealized magnetic feedback",
    topics: ["time-ring"],
    source: { file: RING_DATA, lines: [1, 1] },
    calls:
      "ringExperiment.smallerCases['ideal'].frames[i] (.positions, .errorPct, .orbit), ringExperiment.nominal",
    extraScripts: [RING_DATA],
    animate: true,
    axes: { x: { label: "x (ring radii)", ...cube(1.45) }, y: { label: "y (ring radii)", ...cube(1.45) } },
    note: "The feedback run is a trial with prescribed forces (magnets about 3,000 × Jupiter's at each link: ringExperiment.idealMomentAm2 / jupiterMomentAm2). Same 30 km nudge, same frame and blending as the gravity card; it holds for all 18 orbits.",
    series: (get, _p, t) => nudgeCard(get, "ideal", "Idealized magnetic feedback", t),
  },
  // Not part of magnetic-feedback.gif (the GIF prints only the live number): the spacing error of the same
  // two stored runs over the whole run, used by the archive page's drift chart (pg group).
  {
    id: "ring-nudge-spacing-error",
    title: "The seven-planet ring after a nudge · spacing error",
    topics: ["time-ring"],
    source: { file: RING_DATA, lines: [1, 1] },
    calls: "ringExperiment.smallerCases[k].frames.map(f => [f.orbit, f.errorPct])",
    extraScripts: [RING_DATA],
    animate: true,
    axes: { x: { label: "orbits", range: [0, 18] }, y: { label: "spacing error (%)", scale: "log" } },
    series: (get, _p, t) => {
      const o = nudgeOrbit(t);
      const out: Series[] = [];
      for (const [key, name] of [
        ["gravity", "Gravity alone"],
        ["ideal", "Magnetic feedback"],
      ] as const) {
        const run = ringRun(get, key);
        const f = frameAt(run, o);
        out.push({
          kind: "line",
          label: `${name}, ends at ${run.summary.endOrbits.toFixed(2)} orbits`,
          x: run.frames.map((q: Any) => q.orbit),
          y: run.frames.map((q: Any) => q.errorPct),
        });
        out.push({
          kind: "points",
          label: `${name} now ${f.errorPct.toFixed(2)}% at orbit ${f.orbit.toFixed(2)}`,
          x: [f.orbit],
          y: [f.errorPct],
          size: 7,
        });
      }
      return out;
    },
  },
  // level-6-ring.gif
  {
    id: "time-ring-clock-spots",
    title: "One Time Ring, seven planets",
    topics: ["time-ring"],
    source: { file: MODEL, lines: [291, 315] },
    calls:
      "held, central: 3600e6 · fieldLab.gravity(c, fieldLab.snapshot(c, 0), x, y, 0), c = {...fieldLab.configuration(6, 0), m: M, primaryMass: 200·M}, M = ringExperiment.latticeMassKg; standing on a planet: his page's readout #clockRatio for #clockProbe = rider6 at #level 6 (orbital-levels.js clockModel)",
    extraScripts: [RING_DATA],
    pages: [OL_PAGE],
    dims: 3,
    animate: true,
    axes: {
      x: { label: "x", sym: "r", unit: "m", ...cube(3.7e8) },
      y: { label: "y", sym: "r", unit: "m", ...cube(3.7e8) },
      z: { label: "z", unit: "m", ...cube(3.7e8) },
    },
    note: "Temporal drag in microseconds per distant hour. c is his Level 6 ring with his benchmark planet mass M = 7.615e24 kg at his 200:1 center ratio, the model of his orbital-levels page; his three clock spots are defined there for the ring at rest in its starting layout, so the three numbers do not change as the ring turns. Held outside a planet: 10,000 km above planet 1's surface (his fractional lag × 3600e6). On the central mass: on its surface, midway between two planets. Standing on a planet adds the planet's orbital motion, which only his page computes, so that number is read from his page: 3600e6 × the four-digit fraction it prints. Dot sizes are not to scale. One orbit in the GIF's 80 frames of 0.06 s (an 81st frame closes the loop), played continuously.",
    series: (get, _p, t) => {
      const L = lab(get);
      const { c, k } = ring200(get);
      const s = L.snapshot(c, (c.count * gifClock(t, 81, {}, false)) / 80);
      const s0 = memo(get, "g1-ring200-s0", () => L.snapshot(c, 0));
      const polar = (r: number, a: number): V => [r * Math.cos(a), r * Math.sin(a), 0];
      const drag = (q: V) => US_H * L.gravity(c, s0, q[0], q[1], 0);
      const eps = 1 + 1e-7;
      const heldR = c.r + c.bodyRadius + 1e7;
      const coreAt = polar(c.primaryRadius * eps, Math.PI / c.count);
      const rider = level6Readouts(get).rider6?.usPerHour ?? Number.NaN;
      return [
        path(
          "Shared orbit",
          memo(get, "g1-orbit6", () => circle(c.r)),
          { dashed: true, color: GIF.ring },
        ),
        pts(
          "Planet-sized lattices",
          s.bodies.filter((b: Any) => b.type === "planet").map((b: Any) => b.p),
          { size: 7, color: GIF.ring },
        ),
        pts(
          `Center: ${fmt(k)} planets`,
          s.bodies.filter((b: Any) => b.type !== "planet").map((b: Any) => b.p),
          { size: 16, color: GIF.sun },
        ),
        pts(`Held outside a planet ${drag(polar(heldR, 0)).toFixed(1)} µs/h`, [polar(heldR, s.angle)], {
          size: 5,
          color: GIF.lilac,
        }),
        pts(`Standing on a planet ${rider.toFixed(1)} µs/h`, [polar(c.r + c.bodyRadius * eps, s.angle)], {
          size: 5,
          color: GIF.green,
        }),
        pts(`On the central mass ${drag(coreAt).toFixed(1)} µs/h`, [coreAt], { size: 5, color: HIS.body }),
      ];
    },
  },
  // exterior-clocks.gif, left panel
  {
    id: "held-clock-outside-ring",
    title: "Hold a clock outside the Time Ring · seen from outside",
    topics: ["time-ring"],
    source: { file: MODEL, lines: [291, 315] },
    calls:
      "scene(frame): ringExperiment.smallerCases['ideal'].frames turned by frame.orbit · rotation · 2π, × ringExperiment.radiusKm · 1000; held clock at 2 · ringExperiment.radiusKm · 1000",
    extraScripts: [RING_DATA],
    animate: true,
    axes: {
      x: { label: "x", sym: "r", unit: "m", ...cube(7.5e8) },
      y: { label: "y", sym: "r", unit: "m", ...cube(7.5e8) },
    },
    note: "The ring turns. The clock stays put. The bodies are his stored 18-orbit feedback run of the 136:1 ring turned back into the fixed frame (angle = orbit × rotation × 2π), exactly as his outside-field.js builds it. Frames between his 48 per orbit are blended linearly. The heavy central mass never moves, so it sets almost all of the temporal drag. Timed as the GIF: 80 frames of 0.06 s, frame k at orbit 18·k/79, played continuously between frames.",
    series: (get, _p, t) => {
      const E = get<Any>("ringExperiment");
      const Rm = E.radiusKm * 1000;
      const frame = frameAt(ringRun(get, "ideal"), heldOrbit(t));
      const sc = outsideScene(get, frame);
      const x = HELD_AT * Rm;
      return [
        path2(
          "Ring",
          memo(get, "g1-ringm", () => circle(Rm)),
          { dashed: true },
        ),
        path2(
          "Line to the held clock",
          [
            [0, 0],
            [x, 0],
          ],
          { dashed: true },
        ),
        pts2(
          "Seven planet-sized lattices",
          sc.bodies.slice(0, E.bodyCount).map((b) => b.p),
          { size: 7 },
        ),
        pts2(`Central mass, ${E.centralMassRatio} lattices`, [sc.bodies[E.bodyCount]?.p], { size: 13 }),
        pts2(`Held clock, ${fmt(HELD_AT * E.radiusKm)} km out`, [[x, 0]], { size: 7 }),
      ];
    },
  },
  // exterior-clocks.gif, right panel
  {
    id: "held-clock-wobble",
    title: "Hold a clock outside the Time Ring · wobble over the last orbit",
    topics: ["time-ring"],
    source: { file: MODEL, lines: [291, 315] },
    calls:
      "3600e9 · fieldLab.gravity({kind: 'ring'}, scene(frame), 2 · ringExperiment.radiusKm · 1000, 0, 0) − its mean over ringExperiment.smallerCases['ideal'].frames, at 192·detail frames per orbit",
    params: [RESOLUTION],
    extraScripts: [RING_DATA],
    animate: true,
    axes: {
      x: { label: "orbits before now (the first orbit fills from the left)", range: [-1, 0] },
      y: { label: "wobble (ns per distant hour)", sym: "Lam", range: [-1.3, 1.3] },
    },
    note: "Temporal drag of the clock held at twice the ring radius. scene(frame) is his stored feedback run in the fixed frame with masses and radii from ringExperiment; fieldLab.gravity on it gives the same number as lagAt in his outside-field.js. The strip samples the run at 192 frames per orbit (at 1×), blended between his 48 stored frames per orbit as his animation.js does. The wobble is the lag minus its mean over his stored frames. Peak to peak is max − min over his stored frames, as outside-field.js computes it. Timed as the GIF: 80 frames of 0.06 s, frame k at orbit 18·k/79, played continuously between frames.",
    series: (get, p, t) => {
      const tr = heldTrace(get, HELD_AT);
      const fine = heldFine(get, HELD_AT, detailed(p, 18 * 192 + 1));
      const o = heldOrbit(t);
      const now = heldLag(get, frameAt(ringRun(get, "ideal"), o), HELD_AT);
      // as in the GIF, the first orbit fills the strip from its left edge
      const shift = Math.max(o, 1);
      const x: number[] = [];
      const y: number[] = [];
      fine.orbit.forEach((v, i) => {
        if (v >= o - 1 - 1e-9 && v < o - 1e-9) {
          x.push(v - shift);
          y.push(NS_H * ((fine.lag[i] as number) - tr.mean));
        }
      });
      x.push(o - shift);
      y.push(NS_H * (now - tr.mean));
      return [
        {
          kind: "line",
          sym: "Lam",
          label: `Temporal drag per distant hour ${(US_H * now).toFixed(3)} µs · Wobble over the last orbit · Peak to peak: about ${(NS_H * (tr.max - tr.min)).toFixed(1)} ns/h · Orbit ${o.toFixed(1)} of 18`,
          x,
          y,
        },
        { kind: "line", label: "Center line", x: [-1, 0], y: [0, 0] },
        { kind: "hline", label: "+1 ns", y: 1 },
        { kind: "hline", label: "−1 ns", y: -1 },
      ];
    },
  },
];

const where = (line: number) => `index.html:${line}`;
const GRAVITY = "lab/model.js:291 fieldLab.gravity(config, scene, x, y, z)";
const SNAPSHOT = "lab/model.js:239 fieldLab.snapshot(config, phase)";
const BENCH = `${RING_DATA}:1 ringExperiment.latticeMassKg (benchmark planet mass)`;

export const visuals: Visual[] = [
  {
    id: "central-magnet.gif",
    kind: "gif",
    title: "Start with the Core Magnet",
    where: where(210),
    shows:
      "One striped cylinder magnet (the white stripe shows it spinning about its long axis), a pink arrow along its spin axis, a blue arrow along the chamber axis, and the closed loop the tilted spin axis sweeps around the chamber axis. Legend 'Two axes': Spin axis of the magnet, Chamber axis. No numbers, no axes, no controls.",
    live: "A 3D plot (x, y, z in meters) in the frame chamberLocal returns: the chamber axis in blue (his chamberFrame applied to z), the magnet's spin axis in pink from chamberLocal's core part, 45° from it, the closed cone its tip sweeps around the chamber axis, and the magnet as his striped cylinder at its position (his lab viewer's size: radius 0.01 s, 0.02 s long, along its axis), with a white stripe turning about that axis. No readouts; a Resolution control for the cone.",
    differences: [
      {
        severity: "value",
        text: "His model gives the magnet's axis but not how fast it spins about it, so the white stripe turns at a display rate (once per 2.4 s), not a model rate.",
      },
      { severity: "cosmetic", text: "The two axes are plain lines without arrowheads." },
      { severity: "cosmetic", text: "Metric x, y, z axes are shown; the GIF has none." },
      {
        severity: "value",
        text: "His material: the GIF holds the chamber axis still; his chamberLocal applies the whole-chamber turn Q (2 Hz about z and x at size 5), so the chamber axis and the cone around it turn with it here. The GIF's starting orientation is likewise not a time of his model.",
      },
      {
        severity: "cosmetic",
        text: "Axis and sweep lengths (0.4 m) are a drawing choice; the GIF's lengths are schematic.",
      },
      { severity: "cosmetic", text: "The GIF's side captions are in the plot note." },
    ],
    sources: [
      "lab/model.js:43 fieldLab.chamberLocal(t, s, pattern, precessionHz), the part with type 'core' (.n, .p)",
      "lab/model.js:69 fieldLab.chamberFrame(t, s) (the whole-chamber turn Q, applied to the chamber axis)",
    ],
    plots: ["core-magnet-axes"],
    status: "live",
    reason:
      "The cylinder's length is his lab viewer's (0.02 s); the stripe's turning rate is not a model output (chamberLocal gives only the axis direction and a radius), so it turns at a stated display rate.",
  },
  {
    id: "outer-electromagnets.gif",
    kind: "gif",
    title: "Give it three Orbit Magnets",
    where: where(219),
    shows:
      "The Core Magnet at the center and three small cylinder magnets, each on its own orbit loop; the loops turn. Legend 'Starting planes': XY electromagnet, YZ electromagnet, ZX electromagnet. No numbers, no axes, no controls.",
    live: "A 3D plot in his chamber frame (meters): the three magnets from chamberLocal at their positions, each on its current orbit loop, drawn as his striped cylinders along their axes in the GIF's three colours (blue XY, green YZ, purple ZX), and the Core Magnet as the same pink striped cylinder as in “Start with the Core Magnet”. Same three names. No readouts; a Resolution control for the loops.",
    differences: [
      {
        severity: "value",
        text: "His material: the GIF draws each orbit as a closed loop that re-orients, schematically; the loop drawn is the circle of radius .track normal to chamberLocal's .n at each instant.",
      },
      {
        severity: "value",
        text: "The white stripes turn at a display rate (once per 2.4 s); his model gives each magnet's axis, not its spin rate.",
      },
      { severity: "cosmetic", text: "Metric x, y, z axes are shown; the GIF has none." },
      {
        severity: "value",
        text: "His material: the GIF's sizes and distances are schematic; positions here are his chamberLocal's at his research size 5.",
      },
      { severity: "cosmetic", text: "Dot sizes are not to scale." },
      { severity: "cosmetic", text: "The GIF's side captions are in the plot note." },
    ],
    sources: [
      "lab/model.js:43 fieldLab.chamberLocal(t, 5), parts 7 to 9 (type 'magnet': .p, .n, .plane) and part 6 (core)",
    ],
    plots: ["orbit-magnets-paths"],
    status: "live",
    reason:
      "The magnets' spin about their own axes is not a model output; each orbit loop is the circle of radius .track normal to the model's .n.",
  },
  {
    id: "01-chamber.gif",
    kind: "gif",
    title: "Inside one Time Chamber",
    where: where(229),
    shows:
      "'Ten moving parts': 1 central magnet (pink bar), 3 outer electromagnets (blue bars) and 6 heavy masses (orange balls), with the thin orbit loops of the magnets and the masses turning. Note 'Motion shown schematically.' No numbers beyond the counts, no axes, no controls.",
    live: "A 3D plot in his chamber frame (meters): the six heavy masses from chamberLocal as dots in the GIF's orange, the central magnet and three outer electromagnets as the same striped cylinders as in the first two steps (his lab viewer's size, along each magnet's axis), and each outer part's current orbit loop. A Resolution control for the loops.",
    differences: [
      {
        severity: "value",
        text: "His material: the GIF says 'Motion shown schematically' and draws one loop through both masses of a pair. In chamberLocal each mass circles its pair's spin axis 54.7° off it, so each mass is on its own closed loop, mirrored for its partner; those loops are what is drawn.",
      },
      {
        severity: "missing-feature",
        text: "The spots that show the masses spinning are not drawn, and the magnets' white stripes turn at a display rate (his model gives their axes, not their spin rates).",
      },
      { severity: "cosmetic", text: "Metric x, y, z axes are shown; the GIF has none." },
      {
        severity: "cosmetic",
        text: "The paths carry legend names (heavy mass pair 1 to 3, electromagnet 1 to 3); the GIF leaves them unnamed.",
      },
      { severity: "cosmetic", text: "The GIF's side captions are in the plot note." },
    ],
    sources: ["lab/model.js:43 fieldLab.chamberLocal(t, 5) (10 parts: .type, .p, .pair, .plane)"],
    plots: ["time-chamber-ten-parts"],
    status: "live",
    reason:
      "Body spin (the spots on the masses, the bars' turning) is not returned by chamberLocal and was left out.",
  },
  {
    id: "chamber-network.gif",
    kind: "gif",
    title: "Build a Time Cube",
    where: where(238),
    shows:
      "Left, 'One cube': a turning wireframe cube with a ringed chamber marker at each of its 8 corners, caption 'A chamber at each corner'. Right, 'Six-cube network': six wireframe cubes, one out along each of the six directions from the center, joined by lines through the center, one cube highlighted orange, caption 'One cube on each side of the center'. An arrow leads from left to right. No numbers, no axes, no controls.",
    live: "Two 3D plots in meters: the 8 chamber centers of cubePlacements joined by the cube's 12 edges; and the 48 chamber centers of his six-cube 'research' layout, each cube's edges, and lines from the center to each cube.",
    differences: [
      {
        severity: "value",
        text: "His material: his model cube breathes (fieldLab.breathing inside cubePlacements) and is 8.4 × 8.4 × 6.3 m at t = 0; the GIF turns a rigid equal-edge cube.",
      },
      {
        severity: "value",
        text: "His material: the GIF's network arm lengths are schematic; the cubes sit where his placements({level: 3, layout: 'research'}) puts them.",
      },
      {
        severity: "cosmetic",
        text: "Which cube is orange is a drawing choice: the one furthest along +x, where the GIF's sits.",
      },
      { severity: "cosmetic", text: "The view does not turn by itself as the GIF's does." },
      {
        severity: "cosmetic",
        text: "Lines from the center end at each cube's center (the mean of its 8 chambers).",
      },
      { severity: "cosmetic", text: "Two separate plots; the arrow between the panels is not drawn." },
      { severity: "cosmetic", text: "Metric x, y, z axes are shown; the GIF has none." },
      {
        severity: "cosmetic",
        text: "Cubes carry legend names 'Cube 1' to 'Cube 6', which the GIF does not have.",
      },
    ],
    sources: [
      "lab/model.js:131 fieldLab.cubePlacements(t) (8 corners; uses lab/model.js:127 fieldLab.breathing(t))",
      "lab/model.js:143 fieldLab.placements({level: 3, layout: 'research'}, t) (48 chambers in 6 cubes)",
    ],
    plots: ["time-cube-corners", "six-cube-network"],
    status: "live",
  },
  {
    id: "02-layered-lattice.gif",
    kind: "gif",
    title: "Build a Time Planet",
    where: where(248),
    shows:
      "Left, 'FCC unit cell': a turning cube with 8 white corner sites and 6 blue face-center sites, caption 'Sites at corners and face centers'. Right, 'Layered lattice cutaway': a turning cloud of dots, 'Inner band' and 'Outer band', a circle at the band boundary and a central circle labelled 'Cavity'. Footer: 'A site can hold one chamber or a network of 6 cubes × 8 chambers.' No axes, no controls.",
    live: "One 3D plot in meters for the right panel: his 390 sample sites split into 'Inner band' and 'Outer band', and circles at his cavity radius and his band boundary.",
    differences: [
      { severity: "missing-feature", text: "The left panel (FCC unit cell) is not drawn." },
      {
        severity: "value",
        text: "His material: the GIF's dot cloud has no data file of its own; the dots are his inspectionData sample, which may not be the points the GIF drew.",
      },
      { severity: "cosmetic", text: "The view does not turn by itself." },
      { severity: "cosmetic", text: "Metric x, y, z axes are shown; the GIF has none." },
      { severity: "cosmetic", text: "'Cavity' is a legend entry, not a label inside the circle." },
      { severity: "cosmetic", text: "The footer text is in the plot note." },
    ],
    sources: [`${INSPECTION}:1 inspectionData (.sites, .inner, .boundary)`],
    plots: ["layered-lattice-cutaway"],
    status: "live",
    reason:
      "The left panel's 14-point FCC unit cell has no function or data of its own in his material (no complete conventional cell lies inside his 390-site sample) and was left out; only the cutaway is drawn.",
  },
  {
    id: "temporal-well.gif",
    kind: "gif",
    title: "Moving temporal wells",
    where: where(268),
    shows:
      "'Clock rates in a fixed view': a 3D mesh surface ('Deeper on the surface means more time lost per hour') with two dips that orbit with the two 'Orbiting lattices' on their orbit circle, and two fixed clocks on stems: 'Fixed barycenter' at the center and 'Fixed outer clock' off to one side. Card 'CLOCK LAG, Nanoseconds per distant hour': Fixed barycenter 1,357 ns/h (constant), Fixed outer clock 509 ns/h (lattices in line) to 429 ns/h (broadside). No axes or scales, no controls.",
    live: "A 3D plot: the surface of −clock lag in ns per distant hour over x, y in meters from fieldLab.gravity on his binary, the orbit circle, the two orbiting lattices in green, and the two fixed clocks on stems (green barycenter, purple outer clock) with the same two live readouts in their labels (1,357; 509 to 429). The orbit plays continuously; a Resolution control sets the grid.",
    differences: [
      {
        severity: "value",
        text: "His material: the GIF's dips are shallow and smooth and it gives no depth scale; the surface here is his lag to scale, about 4,800 ns/h deep inside a planet.",
      },
      {
        severity: "value",
        text: "His material: the GIF prints no scale; the surface extent (±120,000 km by ±80,000 km) was matched to its frame.",
      },
      {
        severity: "cosmetic",
        text: "x, y axes in meters and a lag axis in ns/h are shown; the GIF has no axes.",
      },
      { severity: "cosmetic", text: "The readouts are in the legend labels, not in a side card." },
      { severity: "cosmetic", text: "The footer text is in the plot note." },
    ],
    sources: [GRAVITY, SNAPSHOT, "lab/model.js:210 fieldLab.configuration(5, 0) (Level 5 binary)", BENCH],
    plots: ["moving-temporal-wells"],
    status: "live",
  },
  {
    id: "temporal-rate-wave.gif",
    kind: "gif",
    title: "A well moves past a clock",
    where: where(277),
    shows:
      "Left, 'Clock held in one place': top view with nested contour lines of the lag around the two 'Orbiting lattices' (a peanut shape that turns), a barycenter dot and the 'Fixed clock' to the right. Right, 'Delay relative to a distant clock, Nanoseconds of lag per distant hour': the clock's lag against 'Fraction of a binary orbit' (0, ¼, ½, ¾, 1), y from 420 to 520, two peaks (509) and two troughs (429), the part already traversed drawn brighter, a moving marker with a drop line, and the live value (509, 429, ...) in the corner. No controls.",
    live: "Two plots. Trace: the same lag curve against fraction of a binary orbit, y from 420 to 520 ns per distant hour, the traversed part redrawn solid, the marker with its drop line and the live value in its label. Map: top view in meters of the lag with contour lines, over a colour map of the same values, with the orbiting lattices, the barycenter and the fixed clock. Both play the GIF's 90-frame orbit continuously; a Resolution control sets the curve's samples and the map's grid.",
    differences: [
      {
        severity: "cosmetic",
        text: "The contour levels (450, 635, 915 and 1,315 ns/h) are a display choice: the GIF's lines carry no values, so the levels were estimated from where its lines cross the axes in its first frame.",
      },
      {
        severity: "cosmetic",
        text: "The map is coloured under the contour lines (scale to 2,500 ns/h); the GIF draws the lines only.",
      },
      {
        severity: "value",
        text: "His material: the GIF's top view prints no scale; its extent (±120,000 km) was matched to the frame using the fixed clock at 90,000 km.",
      },
      { severity: "cosmetic", text: "The map has x, y axes in meters; the GIF's top view has none." },
      { severity: "cosmetic", text: "The x axis of the trace has decimal ticks, not ¼, ½, ¾." },
      {
        severity: "cosmetic",
        text: "The live value is in the marker's legend label, not in the corner of the panel.",
      },
      { severity: "cosmetic", text: "The not-yet-traversed part of the curve is dashed instead of dimmed." },
      { severity: "cosmetic", text: "The footer text is in the plot note." },
    ],
    sources: [GRAVITY, SNAPSHOT, "lab/model.js:210 fieldLab.configuration(5, 0)", BENCH],
    plots: ["well-passes-clock-map", "well-passes-clock-trace"],
    status: "live",
  },
  {
    id: "04-wells-and-waves.gif",
    kind: "gif",
    title: "Two things a timing experiment can see",
    where: where(286),
    shows:
      "Left, 'Binary gravitational potential': an orange wire mesh with two deep wells that turn, a ball on a stem over each ('Lower on the mesh means deeper potential. Vertical depth represents a value.'). Right, 'Passing gravitational wave': a ring of 8 markers stretched along one axis and squeezed along the other in turn, over a reference circle ('Strain exaggerated for visibility.'). Footer: the height and the shape change are exaggerated. No numbers, no axes, no controls.",
    live: "One 3D plot for the left panel: the surface of −potential, as clock lag in ns per distant hour, over x, y in meters from fieldLab.gravity on his Level 5 binary, with the two bodies and their stems in the GIF's orange. The orbit plays continuously; a Resolution control sets the grid.",
    differences: [
      {
        severity: "missing-feature",
        text: "The right panel (the stretched and squeezed marker ring) is not drawn.",
      },
      {
        severity: "value",
        text: "His material: the GIF says its depth is exaggerated and gives no scale; the depth here is his value in ns/h, so the wells are deeper relative to the mesh.",
      },
      {
        severity: "value",
        text: "His material: the GIF prints no scale; the mesh extent (±70,000 km) was matched to its frame.",
      },
      {
        severity: "value",
        text: "His material: the GIF prints no numbers, so which planet mass its sheet used cannot be told; his native Level 5 configuration is used.",
      },
      {
        severity: "cosmetic",
        text: "x, y axes in meters and a depth axis in ns/h are shown; the GIF has none.",
      },
      { severity: "cosmetic", text: "The footer text is in the plot note." },
    ],
    sources: [GRAVITY, SNAPSHOT, "lab/model.js:210 fieldLab.configuration(5, 0)"],
    plots: ["binary-potential-wells"],
    status: "live",
    reason:
      "The stretched and squeezed marker ring in the right panel is a cartoon that his code does not compute: no function returns marker positions, and drawing it would mean typing the wave pattern ourselves. It was left out. (His fieldLab.radiativeBinary gives only a strain amplitude at a distance, which the GIF does not show.)",
  },
  {
    id: "03-orbital-balance.gif",
    kind: "gif",
    title: "Two different orbits",
    where: where(295),
    shows:
      "Left, 'Time Planet binary, Two spherical-average lattices': two bodies on one orbit circle around a center dot, an arrow from each pointing inward; legend 'Shared barycenter and inward pull'; 'Sideways motion keeps the fall in orbit.' Right, 'Ideal black-hole comparison, One small clock, nonspinning hole': a black disc with an orange rim, a grey circle and a purple orbit with a moving clock; legend 'Event horizon at 1 horizon radius', 'Stability boundary at 3', 'Example clock orbit at 4'. No axes, no controls.",
    live: "Two top-view plots. Binary: the two lattices from fieldLab.snapshot on their shared orbit (meters), the barycenter and an inward arrow on each. Black hole: circles at 1, 3 and 4 horizon radii with the GIF's three legend lines, and the clock at orbitLab.kerr(8, 0, 0).position.",
    differences: [
      { severity: "cosmetic", text: "Both plots are seen face-on; the GIF tilts the orbits into ellipses." },
      { severity: "cosmetic", text: "Axes are shown (meters; horizon radii); the GIF has none." },
      { severity: "cosmetic", text: "The hole is a circle outline, not a filled disc." },
      {
        severity: "cosmetic",
        text: "'Shared barycenter' and 'Inward pull' are two legend entries, not one.",
      },
      {
        severity: "cosmetic",
        text: "The inward arrows have a fixed drawn length of 10,000 km, as the GIF's are fixed short arrows.",
      },
      { severity: "cosmetic", text: "The footer text is in the plot notes." },
    ],
    sources: [
      SNAPSHOT,
      "lab/model.js:210 fieldLab.configuration(5, 0) (.r)",
      "lab/orbit-model.js:26 orbitLab.kerr(radius, spin, inclination, mass) (.position, .cycle, .stable)",
    ],
    plots: ["binary-orbit-balance", "black-hole-clock-orbit"],
    status: "live",
  },
  {
    id: "05-clock-perspectives.gif",
    kind: "gif",
    title: "Two clocks after the same trip",
    where: where(304),
    shows:
      "Two clock dials with 12 marks and one hand each: 'Distant reference clock, Far from the black hole' and 'Clock carried by the traveler, Circular orbit at 4 horizon radii', each with 'x.xx s elapsed on this clock' (0.00 and 0.00, 2.58 and 2.04, 5.17 and 4.09, 7.75 and 6.13, ending at 10 s and 7.91 s). One turn of a hand is 10 s. 'Each clock ticks normally in its own frame.' No controls.",
    live: "One plot with the two dials side by side: face, 12 marks and a hand each, one turn per 10 s, and the same two 'x.xx s elapsed on this clock' readouts in the hands' labels; the traveler's time is the distant time × (1 − kerr(8, 0, 0).meanLoss).",
    differences: [
      {
        severity: "cosmetic",
        text: "Both dials share one plot with blank x, y axes; the GIF has two cards and no axes.",
      },
      {
        severity: "cosmetic",
        text: "The readouts and the two subtitles are legend entries, not text under and over each dial.",
      },
      {
        severity: "cosmetic",
        text: "The dial marks are dots, not short strokes; the hands have no tail or hub.",
      },
    ],
    sources: ["lab/orbit-model.js:26 orbitLab.kerr(8, 0, 0, mass).meanLoss (0.20943)"],
    plots: ["two-clocks-same-trip"],
    status: "live",
  },
  {
    id: "magnetic-feedback.gif",
    kind: "gif",
    title: "The seven-planet ring after a nudge",
    where: where(324),
    shows:
      "Two cards, each a ring of seven planets around a central body, joined by links, over a dashed ring circle and hollow circles at each planet's assigned slot: 'Gravity alone, Jupiter-scale magnets follow the same path' and 'Idealized magnetic feedback, Magnets ~3,000× Jupiter's at each link'. Under each: 'Spacing error' (0.01%, 0.78%, 4.52%, 52%, 95% for gravity; 0.01%, 0.68%, 1.04%, 1.72% for feedback) and 'Orbits' (0.00 up to about 18); the gravity card ends with 'Two planets touch at 14.17 orbits'. 'Both views start with the same 30 km offset. Planet sizes are enlarged.' No axes, no controls.",
    live: "Two plots in ring radii, in the frame turning with the ring: the seven planets and central body of his stored run, links between neighbors, the dashed ring and the assigned slots, with 'Spacing error x% · Orbits y' (and 'Two planets touch at 14.17 orbits' at the end of the gravity run) in the planets' label.",
    differences: [
      { severity: "cosmetic", text: "x, y axes in ring radii are shown; the GIF has none." },
      { severity: "cosmetic", text: "The readouts are in a legend label, not under the card." },
      { severity: "cosmetic", text: "The cards' subtitles and the footer are in the plot notes." },
    ],
    sources: [
      `${RING_DATA}:1 ringExperiment.smallerCases ('gravity', 'ideal': frames[].positions, .errorPct, .orbit; .summary.endOrbits, .contact), .nominal`,
      "research-archive/temporal-field-tests/magnetic-lattice/simulate.py:175 run() (wrote the data)",
    ],
    plots: ["ring-nudge-gravity-alone", "ring-nudge-magnetic-feedback"],
    status: "live",
  },
  {
    id: "level-6-ring.gif",
    kind: "gif",
    title: "One Time Ring, seven planets",
    where: where(335),
    shows:
      "Left, 'Seven-planet ring, Center: 200 planets, about 0.8 of Jupiter': a tilted dashed orbit with seven 'Planet-sized lattices' turning around an orange center, and three clock spots highlighted in turn: one held just outside a planet, one on that planet, one fixed on the central mass. Right, 'TEMPORAL DRAG, Microseconds per distant hour': Held outside a planet 14.4 µs/h, Standing on a planet 24.0 µs/h, On the central mass 68.3 µs/h (constant). Footer: 'After a 300 km nudge the spacing wobbled by 3.4% and never grew over 36 orbits.' No axes, no controls.",
    live: "A 3D plot in meters: the dashed shared orbit, the seven green planet-sized lattices turning continuously around the orange center ('Center: 200 planets'), and the three clock spots in the card's colours with the same three readouts in their labels (14.4, 24.0, 68.3 µs/h).",
    differences: [
      {
        severity: "missing-feature",
        text: "The three clock spots are not highlighted in turn as the GIF's card does.",
      },
      {
        severity: "missing-feature",
        text: "'about 0.8 of Jupiter' is not shown (no Jupiter mass in his code or data this plot reads).",
      },
      {
        severity: "missing-feature",
        text: "The footer about the 300 km nudge is not shown (no callable source).",
      },
      { severity: "cosmetic", text: "x, y, z axes in meters are shown; the GIF has none." },
      { severity: "cosmetic", text: "The three readouts are in legend labels, not a side card." },
    ],
    sources: [
      GRAVITY,
      SNAPSHOT,
      "lab/model.js:212 fieldLab.configuration(6, 0) (Level 6 ring)",
      `${OL_PAGE} #clockProbe / #clockRatio (his readout of rider6; assets/sim/orbital-levels.js:162 clockModel(), private)`,
      BENCH,
    ],
    plots: ["time-ring-clock-spots"],
    status: "live",
    reason:
      "The footer's '300 km nudge, 3.4% over 36 orbits' has no callable source (clockDesigns.ringTrial has a fixed 30 km nudge) and was left out.",
  },
  {
    id: "exterior-clocks.gif",
    kind: "gif",
    title: "Hold a clock outside the Time Ring",
    where: where(344),
    shows:
      "Left, 'Seen from outside, The ring turns. The clock stays put.': top view of 'Seven planet-sized lattices' turning on a dashed ring around the 'Central mass, 136 lattices', and a dashed line out to the 'Held clock, 600,000 km out'. Right, 'TEMPORAL DRAG, Per distant hour': 4.870 µs (4.869 at times), a strip 'Wobble over the last orbit' between dotted '+1 ns' and '−1 ns' lines with 7 cycles per orbit, 'Peak to peak: about 2.1 ns/h', 'Orbit x of 18'. No axes, no controls.",
    live: "Two plots. Top view in meters: the seven lattices and the central mass of his stored feedback run in the fixed frame, the dashed ring, and the dashed line to the held clock 600,000 km out. Strip: the held clock's lag minus its mean over the last orbit, in ns per distant hour, between +1 ns and −1 ns lines, with the live temporal drag (4.870 µs), peak to peak (2.1 ns/h) and 'Orbit x of 18' in its label.",
    differences: [
      {
        severity: "value",
        text: "His material: in 21 of the GIF's 80 frames the drag it prints is 0.001 µs below what his stored run gives at the same orbit, blended as his animation.js does (4.868 for 4.869, 4.869 for 4.870); the offset is about 5e-5 relative, the size of G = 6.674e-11 against his 6.67430e-11 (a guess). The GIF's own sampling cannot be recovered from his files.",
      },
      {
        severity: "value",
        text: "His material: the GIF does not say what its wobble strip is centred on; here it is the mean over his stored frames.",
      },
      {
        severity: "cosmetic",
        text: "Axes are shown on both plots (meters; orbits and ns/h); the GIF has none.",
      },
      { severity: "cosmetic", text: "The readouts are in the strip's legend label, not laid out as a card." },
      { severity: "cosmetic", text: "The footer text is in the plot note." },
    ],
    sources: [
      GRAVITY,
      `${RING_DATA}:1 ringExperiment.smallerCases 'ideal' (18-orbit feedback run), .radiusKm, .latticeMassKg, .centralMassRatio`,
      "research-archive/temporal-field-tests/magnetic-lattice/outside-field.js:20 ringViews / :51 lagAt (his page's version of the same sum)",
    ],
    plots: ["held-clock-outside-ring", "held-clock-wobble"],
    status: "live",
  },
];
