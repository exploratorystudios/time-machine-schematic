// Group pg: the demos of his archive pages (orbital-levels test copy, interplanetary lattice, magnetic
// lattice, clocks outside the lattice, Temporal Field Lab, level-8 lab, orbit lab). Archive pages run
// unmodified and are read through `get("page:<path>")`; everything else is his lab globals and data.
import type { Param, Series } from "@/plot/contract";
import {
  type Any,
  detailed,
  type LabGetter,
  lin,
  log,
  memo,
  type PageEval,
  type PlotDef,
  RESOLUTION,
} from "../plot-def";
import * as g1 from "./g1";
import * as g2 from "./g2";
import * as g3 from "./g3";
import * as g4 from "./g4";
import * as tka from "./tka";
import * as tkb from "./tkb";
import type { Difference, Visual } from "./types";

const TFT = "research-archive/temporal-field-tests";
const OL_DIR = `${TFT}/orbital-levels`;
export const OL = `${OL_DIR}/time_machine.html`;
const ML_DIR = `${TFT}/magnetic-lattice`;
export const ML = `${ML_DIR}/index.html`;
export const OF = `${ML_DIR}/outside-field.html`;
const I3D_DIR = `${ML_DIR}/interplanetary-3d`;
export const I3D = `${I3D_DIR}/index.html`;
const TFL_DIR = `${TFT}/temporal-field-lab`;
export const TFL = `${TFL_DIR}/index.html`;
export const L8 = `${TFL_DIR}/level-8.html`;
export const ORB = `${TFL_DIR}/orbits.html`;
// assets/sim/lattice-data.js is byte-identical to interplanetary-3d/lattice-data.js; the assets path is
// the one the other groups load, and a second copy would redeclare `const latticeTest`.
const LATTICE = "assets/sim/lattice-data.js";
const RING_DATA = `${ML_DIR}/simulation-data.js`;
const L8_CHECKS = `${TFL_DIR}/level8-checks.js`;

type P3 = number[];
const col = (P: P3[], k: number) => P.map((p) => p[k] ?? 0);
const pts = (label: string, P: P3[], size?: number, extra: Partial<Series> = {}): Series =>
  ({
    kind: "points",
    label,
    x: col(P, 0),
    y: col(P, 1),
    ...(P[0] && P[0].length > 2 ? { z: col(P, 2) } : {}),
    ...(size ? { size } : {}),
    ...extra,
  }) as Series;
const path = (label: string, P: P3[], extra: Partial<Series> = {}): Series =>
  ({
    kind: "line",
    label,
    x: col(P, 0),
    y: col(P, 1),
    ...(P[0] && P[0].length > 2 ? { z: col(P, 2) } : {}),
    ...extra,
  }) as Series;
const xy = (label: string, x: number[], y: number[], extra: Partial<Series> = {}): Series =>
  ({ kind: "line", label, x, y, ...extra }) as Series;
const dots = (label: string, x: number[], y: number[], size = 6, extra: Partial<Series> = {}): Series =>
  ({ kind: "points", label, x, y, size, ...extra }) as Series;
const scaled = (P: P3[], k: number) => P.map((p) => p.map((v) => v * k));
const sig = (v: number, n = 4) => {
  if (!Number.isFinite(v)) return "n/a";
  const a = Math.abs(v);
  return a !== 0 && (a >= 1e7 || a < 1e-4) ? v.toExponential(n - 1) : Number(v.toPrecision(n)).toString();
};
const pick = <T>(list: readonly T[], i: number): T =>
  list[Math.max(0, Math.min(list.length - 1, Math.round(i)))] as T;
/** A choice of his (a select, buttons or a checkbox) with his option labels; values 0…n-1 unless given. */
const choice = (id: string, label: string, labels: string[], value: number, values?: number[]): Param => {
  const v = values ?? labels.map((_, i) => i);
  return {
    id,
    label,
    min: Math.min(...v),
    max: Math.max(...v),
    step: v.length > 1 ? Math.min(...v.slice(1).map((x, i) => x - (v[i] as number))) : 1,
    value,
    options: labels.map((l, i) => ({ value: v[i] as number, label: l })),
  };
};
/** His Play button: every one of these pages loads paused. */
const playParam = (label = "play: his Play button"): Param =>
  choice("play", label, ["paused (his page-load state)", "playing"], 0);
const playing = (p: Any) => (p.play ?? 0) >= 0.5;
const cos = (text: string): Difference => ({ severity: "cosmetic", text });
const miss = (text: string): Difference => ({ severity: "missing-feature", text });

/**
 * Equal x/y/z ranges for a 3D scene, so his isotropic camera's proportions survive (a circle stays a
 * circle): `series` stores the half-width of everything it draws, `axisRange` reads it back.
 */
const cubes = new Map<string, number>();
const cubeKey = (id: string, p: Any) =>
  `${id}:${JSON.stringify(Object.entries(p).filter(([k]) => !["phase", "play", "detail", "time"].includes(k)))}`;
const cube = (id: string, p: Any, sets: P3[][]): void => {
  let r = 0;
  for (const set of sets) for (const q of set) for (const v of q) r = Math.max(r, Math.abs(v));
  if (r > 0) cubes.set(cubeKey(id, p), 1.05 * r);
};
const cubeRange = (id: string) => (p: Any) => {
  const r = cubes.get(cubeKey(id, p));
  return r
    ? { x: [-r, r] as [number, number], y: [-r, r] as [number, number], z: [-r, r] as [number, number] }
    : {};
};

/** One polyline that covers every edge by walking out and back along real edges only. */
function wire(sites: P3[], edges: number[][]): P3[] {
  const next = new Map<number, { to: number; id: number }[]>();
  edges.forEach(([a, b], id) => {
    if (a === undefined || b === undefined) return;
    next.set(a, [...(next.get(a) ?? []), { to: b, id }]);
    next.set(b, [...(next.get(b) ?? []), { to: a, id }]);
  });
  const used = new Set<number>();
  const seen = new Set<number>();
  const out: P3[] = [];
  const walk = (k: number) => {
    seen.add(k);
    for (const e of next.get(k) ?? []) {
      if (used.has(e.id)) continue;
      used.add(e.id);
      out.push(sites[e.to] as P3);
      if (!seen.has(e.to)) walk(e.to);
      out.push(sites[k] as P3);
    }
  };
  const start = [...next.keys()][0];
  if (start !== undefined) {
    out.push(sites[start] as P3);
    walk(start);
  }
  return out;
}

/**
 * Runs `body` (a function body with the JSON argument `a`) in one of his pages and copies the result
 * out as JSON, so no object of his realm is kept. The body only calls his functions and reads his data.
 */
export function inPage<T>(get: LabGetter, page: string, body: string, arg: unknown = null): T {
  const P = get<PageEval>(`page:${page}`);
  return JSON.parse(P<string>(`JSON.stringify((a=>{${body}})(${JSON.stringify(arg)}))`)) as T;
}

// ---------------------------------------------------------------------------------------------------
// 1. orbital-levels/time_machine.html
// ---------------------------------------------------------------------------------------------------
const PATTERNS = ["fixed", "sync", "alternating", "traveling"] as const;
const patternParam = choice(
  "pattern",
  "pattern",
  ["Fixed radius", "Synchronized", "Alternating 180°", "Traveling 120°"],
  3,
);
const OL_LEVELS = [
  "1 — one full chamber",
  "2 — 8-chamber cube",
  "3 — full 3-level network",
  "4 — layered lattice / clock studies",
  "5 — mutual gravitational orbits",
  "6 — seven-planet ring",
  "7 — twelve-ring formation",
];
const levelParam = choice("level", "level", OL_LEVELS.slice(0, 3), 1, [1, 2, 3]);
/** His time slider (0–20 s) and his Play button at his default speed 0.05 (his page loads paused at t = 0). */
const olTime = (p: Any, t: number) => (p.time ?? 0) + (playing(p) ? 0.05 * t : 0);

/** Phases for his chamber functions: every motion key at `t` (all ticked) or at 0 (his opening state). */
const PHASES = "Object.fromEntries(Object.keys(motions).map(k=>[k,a.motion?a.t:0]))";

interface Network {
  g: P3[];
  o: P3[];
  c: P3[];
  central: number;
  text: string;
  n: number;
}
export const olNetwork = (get: LabGetter, level: number, pattern: string, motion: number, t: number) =>
  inPage<Network>(
    get,
    OL,
    `const ph=${PHASES};
     const ch=chamberInstances(a.level,ph);
     const s=ch.flatMap((c,i)=>worldSolids(c,i,a.pattern,ph));
     const calc=liveCalc(a.level,ph,orbitState(a.level,ph,0),s);
     const by=k=>s.filter(o=>o.type===k).map(o=>o.p);
     return {g:by('gravity'),o:by('outer'),c:by('central'),central:calc.central,text:delayFormat(calc.central),n:ch.length};`,
    { level, pattern, motion, t },
  );

interface OrbitDelay {
  x: number[];
  total: number[];
  grav: number[];
  motion: number[];
  speed: number;
  mean: number;
  text: string[];
}
/** His orbiting test clock, sampled over his 0..20 s time range; the two probe motions are ticked through his own updateMotionRate. */
export const olOrbitDelay = (get: LabGetter, p: Any) =>
  inPage<OrbitDelay>(
    get,
    OL,
    `const hz=$('orbitHz'),mass=$('chamberMass'),keys=['probeOrbit','probeWobble'];
     const keep=[hz.value,mass.value,...keys.map(k=>({...motions[k]})),...keys.map(k=>motions[k].input.checked)];
     hz.value=a.orbitHz;mass.value=a.chamberMass;
     try{
       for(const k of keys){motions[k].input.checked=!!a[k];updateMotionRate(k,motions[k]);}
       const ph=motionTimes(0),pattern=$('pattern').value;
       const s=chamberInstances(a.level,ph).flatMap((c,i)=>worldSolids(c,i,pattern,ph));
       const out={x:[],total:[],grav:[],motion:[]};let last;
       for(let k=0;k<=a.n;k++){const x=20*k/a.n;last=liveCalc(a.level,ph,orbitState(a.level,ph,x),s);
         out.x.push(x);out.total.push(last.total);out.grav.push(last.grav);out.motion.push(last.motion);}
       const first=liveCalc(a.level,ph,orbitState(a.level,ph,0),s);
       return {...out,speed:first.speed,mean:first.mean,text:[delayFormat(first.total),delayFormat(first.grav),delayFormat(first.motion)]};
     }finally{hz.value=keep[0];mass.value=keep[1];keys.forEach((k,i)=>{Object.assign(motions[k],keep[2+i]);motions[k].input.checked=keep[4+i];});}`,
    p,
  );

const LATTICE_SETTINGS =
  "{module:latticeModules.chamber,pitch:a.pitch,radius:1000*a.radius,cavity:a.cavity/100,unitMass:latticeModules.chamber.mass,layerRatio:a.layerRatio,altitude:1000*a.altitude,circular:true,setSpeed:8000}";
interface LatticeProfile {
  r: number[];
  lag: number[];
  centerDelay: number | null;
  count: number;
  mass: number;
  inner: number;
  boundary: number;
  radius: number;
  orbitRadius: number;
  orbit: { total: number; gravity: number; motion: number; speed: number } | null;
}
export const olLattice = (get: LabGetter, p: Any) =>
  inPage<LatticeProfile>(
    get,
    OL,
    `const s=latticeState(${LATTICE_SETTINGS});const r=[],lag=[];
     for(let i=0;i<=a.n;i++){const x=1.5*s.radius*i/a.n;r.push(x);lag.push(3600*latticePotential(s,x));}
     return {r,lag,centerDelay:s.centerDelay,count:s.count,mass:s.mass,inner:s.inner,boundary:s.boundary,radius:s.radius,
       orbitRadius:s.orbitRadius,orbit:s.orbit&&{total:s.orbit.total,gravity:s.orbit.gravity,motion:s.orbit.motion,speed:s.orbit.speed}};`,
    p,
  );

const GAP_CASES = ["baseline", "candidate", "wide"] as const;
const GAP_LABELS = ["Archived midpoint", "Tighter orbit, near-side clock", "Wide orbit, near-side clock"];
interface GapSummary {
  gravity: number;
  motion: number;
  rate: number;
  rms: number;
  gap: number;
  nearest: number;
  path: P3[];
  satellitePath: P3[];
  label: string;
}
const olGap = (get: LabGetter, key: string) =>
  memo(get, `pg-ol-gap-${key}`, () =>
    inPage<GapSummary>(
      get,
      OL,
      `const r=gapComparison()[a];
       return {gravity:r.gravity,motion:r.motion,rate:r.rate,rms:r.rms,gap:r.gap,nearest:r.nearest,path:r.path,
         satellitePath:r.satellitePath,label:gapConfigurations[a].label};`,
      key,
    ),
  );
const olGapTrace = (get: LabGetter, key: string, n = 400) =>
  memo(get, `pg-ol-gap-trace-${key}-${n}`, () =>
    inPage<{ t: number[]; gravity: number[]; speed: number[] }>(
      get,
      OL,
      `const t=[],gravity=[],speed=[];
       for(let i=0;i<=a.n;i++){const x=10*i/a.n,f=gapSnapshot(gapConfigurations[a.key],x);t.push(x);gravity.push(f.gravity);speed.push(f.speed);}
       return {t,gravity,speed};`,
      { key, n },
    ),
  );

interface MutualOrbit {
  valid: boolean;
  period: number | null;
  centerDelay: number | null;
  d: number;
  bodies: { name: string; radius: number; speed: number; clockLoss: number }[];
  positions: P3[];
  probe: { p: P3; path: P3[]; total: number; gravity: number; motion: number; speed: number } | null;
}
const MUTUAL_SETTINGS =
  "{triangle:!!a.triangle,massFactors:a.triangle?[1,a.massB,a.massC]:[1,a.massB],separation:1000*a.separation}";
export const olMutual = (get: LabGetter, p: Any, phase: number) =>
  inPage<MutualOrbit>(
    get,
    OL,
    `const g=gravityOrbitState(latticeState(),${MUTUAL_SETTINGS});
     const pr=gravityProbeState(g,a.phase);
     return {valid:g.valid,period:g.period,centerDelay:g.centerDelay,d:g.d,
       bodies:g.bodies.map(b=>({name:b.name,radius:b.radius,speed:b.speed,clockLoss:b.clockLoss})),
       positions:gravityOrbitPositions(g,a.phase),
       probe:pr&&{p:pr.p,path:pr.path,total:pr.total,gravity:pr.gravity,motion:pr.motion,speed:pr.speed}};`,
    { ...p, phase },
  );

export interface RingProbe {
  id: string;
  label: string;
  /** his #clockRatio text, "1 − 4.005×10⁻⁹" */
  ratio: string;
  /** his #clockRate text */
  rate: string;
  year: string;
  /** seconds behind per distant hour: 3600 × the number printed in `ratio` */
  lagPerHour: number;
}
const SUPERSCRIPT = "⁻⁰¹²³⁴⁵⁶⁷⁸⁹";
/** The number in his `scientific()` readout "1 − m×10ᵉ" (clock-compare.js:19). */
export function ratioValue(text: string): number {
  const m = /([0-9.]+)×10([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)/.exec(text);
  if (!m) return Number.NaN;
  const exponent = [...(m[2] ?? "")].map((c) => "-0123456789"[SUPERSCRIPT.indexOf(c)]).join("");
  return Number(`${m[1]}e${exponent}`);
}
/**
 * Levels 6 and 7 keep their model inside orbital-levels.js, so the numbers are read from his own
 * readouts: each probe is chosen in his #clockProbe menu, he draws, and his text is copied out.
 */
export const olRingProbes = (get: LabGetter) =>
  memo(get, "pg-ol-ring-probes", () => {
    const raw = inPage<Record<string, { facts: string[]; probes: Omit<RingProbe, "lagPerHour">[] }>>(
      get,
      OL,
      `const lv=$('level'),sel=$('clockProbe'),prev=lv.value,out={};
       for(const L of [6,7]){
         lv.value=String(L);orbitalLevels.switchLevel(L);orbitalLevels.draw(L);
         const ids=[...sel.options].map(o=>o.value);
         out[L]={facts:[...$('orbitHierarchyFacts').children].map(c=>c.textContent),probes:ids.map(id=>{
           sel.value=id;orbitalLevels.draw(L);
           return {id,label:sel.selectedOptions[0].text,ratio:$('clockRatio').textContent,rate:$('clockRate').textContent,year:$('clockYear').textContent};})};
         sel.value=ids[0];orbitalLevels.draw(L);
       }
       lv.value=prev;lv.onchange();
       return out;`,
    );
    return Object.fromEntries(
      Object.entries(raw).map(([level, v]) => [
        level,
        { facts: v.facts, probes: v.probes.map((q) => ({ ...q, lagPerHour: 3600 * ratioValue(q.ratio) })) },
      ]),
    ) as Record<string, { facts: string[]; probes: RingProbe[] }>;
  });

/** The lag rate his clock-comparison widget is handed at each level's opening state (s per distant hour). */
export function olClockRate(get: LabGetter, level: number): { label: string; lagPerHour: number } {
  if (level >= 6) {
    const probe = olRingProbes(get)[String(level)]?.probes[0];
    return { label: probe?.label ?? "", lagPerHour: probe?.lagPerHour ?? Number.NaN };
  }
  return memo(get, `pg-ol-clock-rate-${level}`, () =>
    inPage<{ label: string; lagPerHour: number }>(
      get,
      OL,
      `if(a===4)return {label:'Lattice center clock',lagPerHour:latticeState().centerDelay};
       if(a===5)return {label:'Free-falling probe clock',lagPerHour:gravityProbeState(gravityOrbitState(),0).total};
       const ph=motionTimes(0),s=chamberInstances(a,ph).flatMap((c,i)=>worldSolids(c,i,$('pattern').value,ph));
       return {label:'Orbiting test clock',lagPerHour:liveCalc(a,ph,orbitState(a,ph,0),s).total};`,
      level,
    ),
  );
}

const olDefs: PlotDef[] = [
  {
    id: "ol-chamber-network",
    title: "Nested chamber component & wave lab · one chamber, 8-chamber cube, full network",
    topics: ["time-chamber", "time-cube"],
    source: { file: OL, lines: [1032, 1059] },
    calls:
      "chamberInstances(level, phases).flatMap((ch, i) => worldSolids(ch, i, pattern, phases)); liveCalc(level, phases, orbitState(level, phases), solids).central; phases = every motion key at his time (motion 1) or 0 (motion 0); time = his time slider, advancing at his speed 0.05 with play",
    pages: [OL],
    dims: 3,
    animate: true,
    params: [
      levelParam,
      patternParam,
      choice(
        "motion",
        "motion: his motion checkboxes",
        ["none ticked (his opening state)", "every motion ticked"],
        0,
      ),
      { id: "time", label: "time (s)", min: 0, max: 20, step: 0.01, value: 0 },
      playParam(),
    ],
    axes: { x: { label: "x", unit: "m" }, y: { label: "y", unit: "m" }, z: { label: "z", unit: "m" } },
    note: "His page loads paused at t = 0; play advances his time at his default speed (0.05 simulated s per second). With no motion ticked (his opening state) nothing moves and the centre reads 13.415, 14.174 and 40.316 as/h for levels 1 to 3.",
    series: (get, p, t) => {
      const r = olNetwork(
        get,
        Math.round(p.level),
        pick(PATTERNS, p.pattern),
        Math.round(p.motion),
        olTime(p, t),
      );
      return [
        pts(`Mass spheres (${r.g.length}) in ${r.n} chamber${r.n > 1 ? "s" : ""}`, r.g, 4),
        pts(`Outer magnets (${r.o.length})`, r.o, 3),
        pts(`Central magnets · centre clock ${r.text}`, r.c, 3),
      ];
    },
  },
  {
    id: "ol-orbit-delay",
    title: "Orbiting critical temporal distortion point",
    topics: ["time-cube"],
    source: { file: OL, lines: [670, 707] },
    calls:
      "liveCalc(level, phases, orbitState(level, phases, time), solids).{total, grav, motion} with #orbitHz = orbitHz, #chamberMass = chamberMass and his probe motions 'Travel along orbit' (probeOrbit) and 'Vertical wobble' (probeWobble) ticked or not; time = 20·k/n, k = 0…n, n = 80·detail (his page has no trace; 81 points at 1×)",
    pages: [OL],
    params: [
      levelParam,
      {
        id: "orbitHz",
        sym: "f",
        label: "orbit frequency (Hz)",
        min: 0,
        max: 50,
        step: 0.000001,
        value: 0.05,
      },
      {
        id: "chamberMass",
        label: "chamber mass (kg)",
        min: 0,
        max: 505000000,
        step: 1000,
        value: 5050000,
      },
      choice("probeOrbit", "probeOrbit: his “Travel along orbit” checkbox", ["off", "on"], 0),
      choice("probeWobble", "probeWobble: his “Vertical wobble” checkbox", ["off", "on"], 0),
      RESOLUTION,
    ],
    axes: {
      x: { label: "simulation time", sym: "t", unit: "s", range: [0, 20] },
      y: { label: "clock delay per hour", sym: "Lam", unit: "s/h", scale: "log" },
    },
    note: "His inputs are set for the call and put back afterwards. With the probe motions unticked (his opening state) the motion term is 0 and has no line on the log axis.",
    series: (get, p) => {
      const r = olOrbitDelay(get, { ...p, level: Math.round(p.level), n: detailed(p, 81) - 1 });
      const positive = (y: number[]) => r.x.map((x, i) => [x, y[i] ?? 0]).filter((q) => (q[1] ?? 0) > 0);
      return (
        [
          [`Combined delay ${r.text[0]} · speed ${r.speed.toFixed(4)} m/s`, r.total, { sym: "Lam" }],
          [`Gravity ${r.text[1]}`, r.grav, {}],
          [`Motion ${r.text[2]}`, r.motion, { dashed: true }],
        ] as [string, number[], Partial<Series>][]
      ).flatMap(([label, y, extra]) => {
        const P = positive(y);
        return P.length ? [path(label, P, extra)] : [];
      });
    },
  },
  {
    id: "ol-lattice-potential",
    title: "Layered chamber lattice · clock lag from the centre outward",
    topics: ["time-planet"],
    source: { file: OL, lines: [505, 537] },
    calls:
      "state = latticeState({module: latticeModules.chamber, pitch, radius: 1000·radius, cavity: cavity/100, unitMass: latticeModules.chamber.mass, layerRatio, altitude: 1000·altitude, circular: true}); 3600·latticePotential(state, r) for r = 1.5·radius·i/n, i = 0…n, n = 150·detail; state.centerDelay; state.orbit.total",
    pages: [OL],
    params: [
      { id: "pitch", label: "site spacing (m)", min: 0.01, max: 1e12, step: 0.01, value: 10 },
      {
        id: "radius",
        sym: "r",
        label: "outer radius (km)",
        min: 0.01,
        max: 1e12,
        step: 0.0001,
        value: 6371.0084,
      },
      { id: "cavity", label: "cavity radius (% of outer)", min: 0, max: 99, step: 1, value: 25 },
      { id: "layerRatio", label: "outer / inner layer density", min: 0.01, max: 100, step: 0.01, value: 0.6 },
      { id: "altitude", label: "outer clock altitude (km)", min: 0.01, max: 1e12, step: 0.01, value: 300 },
      RESOLUTION,
    ],
    axes: {
      x: { label: "radius", sym: "r", unit: "km" },
      y: { label: "clock lag per hour", sym: "Lam", unit: "µs/h" },
    },
    note: "µs/h is his s/h × 1e6. Slider limits are the ones his latticeSettings() applies (safeInput caps at 1e12, floors at 0.01).",
    series: (get, p) => {
      const n = detailed(p, 151) - 1;
      const s = olLattice(get, { ...p, n });
      const out: Series[] = [
        xy(
          `Held clock at radius r · ${sig(s.count)} sites, ${sig(s.mass)} kg`,
          s.r.map((v) => v / 1000),
          s.lag.map((v) => v * 1e6),
          { sym: "Lam" },
        ),
        dots(
          "Cavity wall, layer boundary, outer surface",
          [s.inner, s.boundary, s.radius].map((v) => v / 1000),
          [s.inner, s.boundary, s.radius].map((v) => {
            const i = Math.min(n, Math.round((n * v) / (1.5 * s.radius)));
            return (s.lag[i] ?? 0) * 1e6;
          }),
          5,
        ),
      ];
      if (s.centerDelay !== null)
        out.push({
          kind: "hline",
          label: `Lattice centre ${sig(s.centerDelay * 1e6, 5)} µs/h`,
          y: s.centerDelay * 1e6,
        });
      if (s.orbit)
        out.push(
          dots(
            `Outer moving clock ${sig(s.orbit.total * 1e6, 5)} µs/h at ${sig(s.orbit.speed / 1000, 5)} km/s`,
            [s.orbitRadius / 1000],
            [s.orbit.total * 1e6],
            7,
          ),
        );
      return out;
    },
  },
  {
    id: "ol-outer-gap-scene",
    title: "Prograde circumbinary gap · two large chambers, a satellite and the gap clock",
    topics: ["time-cube"],
    source: { file: OL, lines: [1061, 1125] },
    calls:
      "paused: gapPreview(gapConfigurations[outerCase], gapComparison()[outerCase], 0) (his page-load preview); outerPlay: gapSnapshot(gapConfigurations[outerCase], outerTime·rate) with outerTime advancing 0.10 s per second through 10/rate, as his tick(); gapComparison()[outerCase].{path, satellitePath, gravity, motion, gap}",
    pages: [OL],
    dims: 3,
    animate: true,
    params: [
      choice("outerCase", "outerCase: configuration", GAP_LABELS, 1),
      choice(
        "outerPlay",
        "outerPlay: his “Play study path” button",
        ["paused (his page-load state)", "playing"],
        0,
      ),
    ],
    axes: { x: { label: "x", unit: "m" }, y: { label: "y", unit: "m" }, z: { label: "z", unit: "m" } },
    note: "His page loads on the preview pose (gapPreview at t = 0, every motion unticked); his play button runs the reference motion at 0.10 simulated s per second through his 10 s window divided by the case's rate factor.",
    series: (get, p, t) => {
      const key = pick(GAP_CASES, p.outerCase);
      const sum = olGap(get, key);
      const f = inPage<{ centers: P3[]; g: P3[]; m: P3[]; probe: P3; gravity: number; speed: number }>(
        get,
        OL,
        `const cfg=gapConfigurations[a.key],r=gapComparison()[a.key],f=a.play?gapSnapshot(cfg,((.10*a.t)%(10/r.rate))*r.rate):gapPreview(cfg,r,0);
         return {centers:f.chambers.map(c=>c.c),g:f.solids.filter(o=>o.type==='gravity').map(o=>o.p),
           m:f.solids.filter(o=>o.type!=='gravity').map(o=>o.p),probe:f.probe,gravity:f.gravity,speed:f.speed};`,
        { key, t, play: (p.outerPlay ?? 0) >= 0.5 },
      );
      return [
        pts(`${sum.label}: chamber centres, closest gap ${sig(sum.gap)} m`, f.centers, 8),
        pts("Mass spheres", f.g, 3),
        pts("Magnets", f.m, 2),
        pts(
          `Gap clock · gravity ${f.gravity.toExponential(3)} s/h, speed ${sig(f.speed)} m/s`,
          [f.probe],
          6,
          {
            sym: "Lam",
          },
        ),
        path("Gap clock path (first 2 s)", sum.path),
        path("Satellite path (first 2 s)", sum.satellitePath, { dashed: true }),
      ];
    },
  },
  {
    id: "ol-outer-gap-gravity",
    title: "Prograde circumbinary gap · gravity delay of the gap clock over the test window",
    topics: ["time-cube"],
    source: { file: OL, lines: [1099, 1125] },
    calls:
      "gapSnapshot(gapConfigurations[outerCase], time).gravity for time = 10·i/n, i = 0…n, n = 400·detail; gapComparison()[outerCase].{gravity, motion, rate}",
    pages: [OL],
    params: [choice("outerCase", "outerCase: configuration", GAP_LABELS, 1), RESOLUTION],
    axes: {
      x: { label: "time in his test window", sym: "t", unit: "s", range: [0, 10] },
      y: { label: "gravity delay per hour", sym: "Lam", unit: "s/h" },
    },
    series: (get, p) => {
      const key = pick(GAP_CASES, p.outerCase);
      const sum = olGap(get, key);
      const tr = olGapTrace(get, key, detailed(p, 401) - 1);
      return [
        xy(
          `${sum.label} · motion ${sig(sum.motion * 1e9, 5)} ns/h at ${sig(sum.rate)}× rate`,
          tr.t,
          tr.gravity,
          { sym: "Lam" },
        ),
        { kind: "hline", label: `Mean over the window ${sig(sum.gravity, 5)} s/h`, y: sum.gravity },
      ];
    },
  },
  {
    id: "ol-hollow-shell-loss",
    title: "Ideal hollow shell · centre clock loss against shell mass",
    topics: ["time-planet"],
    source: { file: OL, lines: [465, 475] },
    calls:
      "shellAt(1000·planetRadius, mass).{loss, pressureRatio}; his shell at shellMass·earthMass; target line at shellTarget/100",
    pages: [OL],
    params: [
      {
        id: "planetRadius",
        sym: "r",
        label: "shell radius (km)",
        min: 0.000001,
        max: 1e12,
        step: 0.0001,
        value: 6371.0084,
      },
      { id: "shellMass", label: "shell mass (Earth masses)", min: 0, max: 1e30, step: 0.01, value: 1 },
      { id: "shellTarget", label: "target centre clock loss (%)", min: 0, max: 100, step: 1, value: 10 },
    ],
    axes: {
      x: { label: "shell mass", unit: "kg", scale: "log" },
      y: { label: "fraction of the distant rate", scale: "log" },
    },
    series: (get, p) => {
      const masses = log(1e22, 1e34, 121);
      const rows = inPage<{ loss: number | null; pressureRatio: number | null }[]>(
        get,
        OL,
        "return a.m.map(m=>{const s=shellAt(1000*a.r,m);return {loss:s.loss,pressureRatio:s.pressureRatio};});",
        { r: p.planetRadius, m: masses },
      );
      const own = inPage<{ mass: number; loss: number | null; text: string }>(
        get,
        OL,
        "const s=shellAt(1000*a.r,a.k*earthMass);return {mass:s.mass,loss:s.loss,text:delayFormat(3600*s.loss)};",
        { r: p.planetRadius, k: p.shellMass },
      );
      const keep = (k: "loss" | "pressureRatio") =>
        masses
          .map((m, i) => [m, rows[i]?.[k] ?? Number.NaN])
          .filter((q) => Number.isFinite(q[1]) && (q[1] ?? 0) > 0);
      const out: Series[] = [
        path("Centre clock loss 1 − lapse", keep("loss"), { sym: "Lam" }),
        path("Shell pressure ratio", keep("pressureRatio"), { dashed: true }),
      ];
      if (own.loss !== null && own.loss > 0)
        out.push(
          dots(
            `Shell of ${sig(p.shellMass)} Earth masses: centre clock ${own.text}`,
            [own.mass],
            [own.loss],
            7,
          ),
        );
      if (p.shellTarget > 0)
        out.push({ kind: "hline", label: `Target ${sig(p.shellTarget)}%`, y: p.shellTarget / 100 });
      return out;
    },
  },
  {
    id: "ol-mutual-orbit",
    title: "Level 5 · Mutual gravitational orbits and the free-falling outer clock",
    topics: ["time-pair"],
    source: { file: OL, lines: [544, 584] },
    calls:
      "g = gravityOrbitState(latticeState(), {triangle, massFactors: [1, massB, massC], separation: 1000·separation}); gravityOrbitPositions(g, phase); gravityProbeState(g, phase).{p, path, total}; phase = 0 (his page-load state) or, with play (his “Play mutual orbit”), his time at speed 0.05",
    pages: [OL],
    animate: true,
    params: [
      choice("triangle", "triangle: shape", ["Circular binary", "Equilateral triple"], 0),
      { id: "separation", label: "separation (km)", min: 0.001, max: 1e12, step: 0.001, value: 60000 },
      { id: "massB", label: "mass of B (× lattice A)", min: 0.001, max: 1000, step: 0.001, value: 1 },
      {
        id: "massC",
        label: "mass of C (× lattice A, triangle only)",
        min: 0.001,
        max: 1000,
        step: 0.001,
        value: 1,
      },
      playParam("play: his “Play mutual orbit” button"),
    ],
    axes: {
      x: { label: "x in the orbit plane", unit: "km" },
      y: { label: "z in the orbit plane", unit: "km" },
    },
    note: "The orbit lies in his x–z plane. His page loads with the formation still (phase 0); his “Play mutual orbit” ticks the formation motion and plays his time at his default speed 0.05 simulated s per second (gravityOrbitAngle = 2π·phase/1.6).",
    series: (get, p, t) => {
      const r = olMutual(get, p, playing(p) ? 0.05 * t : 0);
      const flat = (P: P3[]) => P.map((q) => [(q[0] ?? 0) / 1000, (q[2] ?? 0) / 1000]);
      const out: Series[] = [
        pts(
          r.valid
            ? `${r.bodies.map((b) => b.name).join(", ")} · period ${sig((r.period ?? 0) / 3600, 5)} h, centre ${r.centerDelay === null ? "occupied" : `${sig(r.centerDelay * 1e6, 5)} µs/h`}`
            : "Lattices (his model withholds this configuration)",
          flat(r.positions),
          9,
        ),
      ];
      if (r.probe) {
        out.push(path("Outer clock path", flat(r.probe.path), { dashed: true }));
        out.push(
          pts(`Free-falling outer clock ${sig(r.probe.total * 1e9, 5)} ns/h`, flat([r.probe.p]), 6, {
            sym: "Lam",
          }),
        );
      }
      return out;
    },
  },
  {
    id: "ol-near-zero-clock",
    title: "Near-zero clock-rate limit",
    topics: ["black-hole-clocks"],
    source: { file: OL, lines: [585, 589] },
    calls:
      "schwarzschildClockTarget(rate).{orbitRadius, hoverGap} on 249·detail + 1 rates from 0.001 to 0.999",
    pages: [OL],
    params: [
      {
        id: "rate",
        sym: "nu",
        label: "target clock rate (s/s)",
        min: 0,
        max: 0.999999,
        step: 0.000001,
        value: 0.01,
      },
      RESOLUTION,
    ],
    axes: {
      x: { label: "clock rate", sym: "nu", unit: "s/s", range: [0, 1] },
      y: { label: "Schwarzschild radii", unit: "r_s", scale: "log" },
    },
    series: (get, p) => {
      const n = detailed(p, 250);
      const rates = [...lin(0.001, 0.999, n), p.rate, Math.SQRT1_2];
      const rows = inPage<{ orbitRadius: number; hoverGap: number }[]>(
        get,
        OL,
        "return a.map(r=>{const s=schwarzschildClockTarget(r);return {orbitRadius:s.orbitRadius,hoverGap:s.hoverGap};});",
        rates,
      );
      const at = rows[n] ?? { orbitRadius: Number.NaN, hoverGap: Number.NaN };
      const stable = rows[n + 1] ?? at;
      const curve = rows.slice(0, n);
      return [
        xy(
          "Circular orbit radius",
          rates.slice(0, n),
          curve.map((s) => s.orbitRadius),
          { sym: "r" },
        ),
        xy(
          "Hover gap above the horizon",
          rates.slice(0, n),
          curve.map((s) => s.hoverGap),
          { dashed: true },
        ),
        dots(
          `Target ${sig(p.rate, 6)} s/s: orbit at ${sig(at.orbitRadius, 6)} r_s, hover gap ${sig(at.hoverGap, 5)} r_s`,
          at.hoverGap > 0 ? [p.rate, p.rate] : [p.rate],
          at.hoverGap > 0 ? [at.orbitRadius, at.hoverGap] : [at.orbitRadius],
        ),
        dots(
          `Minimum stable circular rate 0.707107 s/s at ${sig(stable.orbitRadius)} r_s`,
          [Math.SQRT1_2],
          [stable.orbitRadius],
          5,
        ),
      ];
    },
  },
  {
    id: "ol-ring-probe-clocks",
    title: "Level 6 · Seven-planet ring and Level 7 · Twelve-ring formation: probe clocks",
    topics: ["time-ring", "ring-array"],
    source: { file: `${OL_DIR}/orbital-levels.js`, lines: [162, 222] },
    calls:
      "his readout #clockRatio (clockCompare.update({lagPerHour: 3600·chosen.lag})) after choosing each #clockProbe option at #level 6 and 7 and calling orbitalLevels.draw(level)",
    pages: [OL],
    axes: {
      x: { label: "probe clock (in his menu order)" },
      y: { label: "clock lag per distant hour", sym: "Lam", unit: "µs/h", scale: "log" },
    },
    note: "ring(), clockModel() and tierPotential() are private to his script, so each value is 3600 × the four-digit number in his own readout, in µs/h. The bodies' positions are not readable from his code and are not drawn.",
    series: (get) => {
      const all = olRingProbes(get);
      return ["6", "7"].map((level) => {
        const probes = all[level]?.probes ?? [];
        return dots(
          `Level ${level}: ${probes.map((q) => `${q.label} ${q.rate.replace(" per distant hour", "/h")}`).join(" · ")}`,
          probes.map((_, i) => i + 1),
          probes.map((q) => q.lagPerHour * 1e6),
          7,
        );
      });
    },
  },
  {
    id: "ol-clock-comparison",
    title: "Clock comparison · how far the probe clock falls behind",
    topics: ["two-clocks"],
    source: { file: `${OL_DIR}/clock-compare.js`, lines: [124, 141] },
    calls:
      "lagPerHour handed to clockCompare.update at each level: liveCalc(level, …).total (1–3), latticeState().centerDelay (4), gravityProbeState(gravityOrbitState(), 0).total (5), 3600·chosen.lag read from #clockRatio (6, 7); behind = lagPerHour/3600 × distant; clockCompare.duration()",
    pages: [OL],
    params: [choice("level", "level", OL_LEVELS, 1, [1, 2, 3, 4, 5, 6, 7])],
    axes: {
      x: { label: "distant observer's clock", sym: "t", unit: "s", range: [0, 3600] },
      y: { label: "probe clock behind by", sym: "Lam", unit: "s" },
    },
    note: "A constant rate times the distant time is the branch his widget takes on a new key or a rewind (clock-compare.js:129). Levels use their opening state; levels 6 and 7 use the exterior stationary clock.",
    series: (get, p) => {
      const level = Math.round(p.level);
      const r = olClockRate(get, level);
      const text = inPage<string[]>(
        get,
        OL,
        "return [clockCompare.duration(a),clockCompare.duration(a/3600*31557600)];",
        r.lagPerHour,
      );
      const x = lin(0, 3600, 61);
      return [
        xy(
          `Level ${level} · ${r.label}: ${text[0]} per distant hour, ${text[1]} per year`,
          x,
          x.map((s) => (r.lagPerHour / 3600) * s),
          {
            sym: "Lam",
          },
        ),
      ];
    },
  },
];

// ---------------------------------------------------------------------------------------------------
// 2. interplanetary-3d/index.html (everything on the page is read from latticeTest)
// ---------------------------------------------------------------------------------------------------
const auBox = (half: number) => ({
  x: { label: "x", unit: "AU", range: [-half, half] as [number, number] },
  y: { label: "y", unit: "AU", range: [-half, half] as [number, number] },
  z: { label: "z", unit: "AU", range: [-half, half] as [number, number] },
});

/** His drawFormation() ring schematic: each site drawn as a ring of radius min(0.097, 0.15·radius) AU with model.ring's lattices on it. */
const I3D_COLOR = {
  edge: "#587ea2",
  ring: "#5986a2",
  core: "#e7a866",
  lattice: "#9ee1cc",
  star: "#f2c88a",
  probe: "#fff1b6",
};
function i3dRings(T: Any, sites: P3[], radius: number): Series[] {
  const r = Math.min(0.097, 0.15 * radius);
  const circle = lin(0, 2 * Math.PI, 73);
  return [
    ...sites.map((q, i) =>
      path(
        `Ring ${i + 1} (drawn enlarged, as his)`,
        circle.map((a) => [(q[0] ?? 0) + r * Math.cos(a), (q[1] ?? 0) + r * Math.sin(a), q[2] ?? 0]),
        { color: I3D_COLOR.ring },
      ),
    ),
    pts(
      "Lattices on each ring (his model.ring)",
      sites.flatMap((q) =>
        (T.ring as number[][]).map(([x = 0, y = 0]) => [(q[0] ?? 0) + r * x, (q[1] ?? 0) + r * y, q[2] ?? 0]),
      ),
      2,
      { color: I3D_COLOR.lattice },
    ),
  ];
}

const i3dDefs: PlotDef[] = [
  {
    id: "i3d-natural-orbit-scene",
    title: "Interplanetary lattice in 3D · natural orbit",
    topics: ["planetary-lattice"],
    source: { file: LATTICE, lines: [1, 1] },
    calls:
      "latticeTest.natural.sites × natural.radiusAU, natural.edges, natural.frames[i].{years, nearNsHour, farNsHour}; probes as his drawFormation(): scale(sites[0], radiusAU + nearGapAU), farPosition (rotateXY by −angle in the co-rotating view); rings of latticeTest.ring at min(0.097, 0.15·radiusAU) AU; i = his time slider, advancing one orbit per 10.5 s to the last frame with play, as his tick(); inertial = 1: his rotateXY(site, 2π·i/192) (viewer.js:46)",
    extraScripts: [LATTICE],
    pages: [I3D],
    dims: 3,
    animate: true,
    params: [
      choice("inertial", "inertial: his orbit-frame menu", ["Co-rotating view", "Inertial view"], 0),
      { id: "time", label: "time (frame)", min: 0, max: 192, step: 1, value: 0 },
      playParam(),
    ],
    axes: auBox(2.1),
    note: "His page loads paused on frame 0; play runs to the last frame in 10.5 s and stops, as his tick() does.",
    series: (get, p, t) => {
      const N = get<Any>("latticeTest").natural;
      const end = N.frames.length - 1;
      const i = playing(p) ? Math.min(end, Math.floor(p.time + (t / 10.5) * end)) : Math.round(p.time);
      const f = N.frames[i];
      const still: P3[] = scaled(N.sites, N.radiusAU);
      const sites =
        p.inertial >= 0.5
          ? inPage<P3[]>(get, I3D, "return a.sites.map(q=>rotateXY(q,a.i/(natural.frames.length-1)*tau));", {
              sites: still,
              i,
            })
          : still;
      // his two probe markers, placed as his drawFormation() does with his scale() and rotateXY()
      const probes = inPage<{ near: P3; far: P3 }>(
        get,
        I3D,
        `const ang=a.i/(natural.frames.length-1)*tau,rot=a.inertial?q=>rotateXY(q,ang):q=>q;
         return {near:scale(rot(natural.sites[0]),natural.radiusAU+model.nearGapAU),far:a.inertial?model.farPosition:rotateXY(model.farPosition,-ang)};`,
        { i, inertial: p.inertial >= 0.5 },
      );
      return [
        pts(
          `12 assemblies, ${sig(N.spacingAU)} AU apart · ${sig(f.years, 3)} of ${sig(N.periodYears)} years`,
          sites,
          4,
          { color: I3D_COLOR.core },
        ),
        path("Neighbor links", wire(sites, N.edges), { color: I3D_COLOR.edge }),
        pts(`Central primary (${N.primaryMassRatio}× one assembly)`, [[0, 0, 0]], 10, {
          color: I3D_COLOR.star,
        }),
        pts(`Near outside · near-outside probe ${sig(f.nearNsHour / 1000, 5)} µs/h`, [probes.near], 5, {
          sym: "Lam",
          color: I3D_COLOR.probe,
        }),
        pts(`2 AU · far probe ${sig(f.farNsHour / 1000, 5)} µs/h`, [probes.far], 5, {
          sym: "Lam",
          color: I3D_COLOR.probe,
        }),
        ...i3dRings(get<Any>("latticeTest"), sites, N.radiusAU),
      ];
    },
  },
  {
    id: "i3d-natural-orbit-lags",
    title: "Interplanetary lattice in 3D · natural orbit: probe clock lags over one orbit",
    topics: ["planetary-lattice"],
    source: { file: LATTICE, lines: [1, 1] },
    calls: "latticeTest.natural.frames.map(f => [f.years, f.nearNsHour, f.farNsHour])",
    extraScripts: [LATTICE],
    axes: {
      x: { label: "time", sym: "t", unit: "years" },
      y: { label: "clock lag per hour", sym: "Lam", unit: "µs/h" },
    },
    note: "µs/h is his ns/h ÷ 1000.",
    series: (get) => {
      const N = get<Any>("latticeTest").natural;
      const years = N.frames.map((f: Any) => f.years);
      return [
        xy(
          `Near-outside probe, starts at ${sig(N.frames[0].nearNsHour / 1000, 5)} µs/h`,
          years,
          N.frames.map((f: Any) => f.nearNsHour / 1000),
          { sym: "Lam" },
        ),
        xy(
          `Far probe, starts at ${sig(N.frames[0].farNsHour / 1000, 5)} µs/h`,
          years,
          N.frames.map((f: Any) => f.farNsHour / 1000),
        ),
      ];
    },
  },
  {
    id: "i3d-held-stasis-scene",
    title: "Interplanetary lattice in 3D · held stasis",
    topics: ["planetary-lattice"],
    source: { file: LATTICE, lines: [1, 1] },
    calls:
      "latticeTest.sites × latticeTest.frames[0].spacingAU, latticeTest.edges, latticeTest.frames[0].{centerNsHour, nearNsHour, farNsHour, compactness}, latticeTest.holdingForceN; probes as his viewer draws them: centre, nearDirection × (spacing + nearGapAU), farPosition; rings of latticeTest.ring at min(0.097, 0.15·spacing) AU",
    extraScripts: [LATTICE],
    dims: 3,
    axes: auBox(2.1),
    note: "Each site is one seven-lattice ring, drawn enlarged as his page does (radius min(0.097, 0.15·spacing) AU).",
    series: (get) => {
      const T = get<Any>("latticeTest");
      const f = T.frames[0];
      const radius: number = f.spacingAU;
      const sites = scaled(T.sites, radius);
      const out: Series[] = [
        pts(
          `12 held rings, ${sig(radius)} AU apart · holding force ${T.holdingForceN.toExponential(2)} N each`,
          sites,
          4,
          { color: I3D_COLOR.core },
        ),
        path("Neighbor links", wire(sites, T.edges), { color: I3D_COLOR.edge }),
        pts(
          `Center ${sig(f.centerNsHour, 4)} ns/h · near probe ${sig(f.nearNsHour / 1000, 4)} µs/h · far probe ${sig(f.farNsHour, 4)} ns/h`,
          [[0, 0, 0]],
          5,
          { sym: "Lam", color: I3D_COLOR.probe },
        ),
      ];
      // his drawFormation(): the unit-spacing links dashed when the held spacing is under 0.97 AU, the near probe past 0.2 AU
      if (radius < 0.97)
        out.push(path("Unit-spacing links", wire(T.sites, T.edges), { color: "#32475f", dashed: true }));
      if (radius > 0.2)
        out.push(
          pts(
            "Near outside probe",
            [(T.nearDirection as number[]).map((v) => v * (radius + T.nearGapAU))],
            5,
            { sym: "Lam", color: I3D_COLOR.probe },
          ),
        );
      out.push(pts("2 AU probe", [T.farPosition], 5, { sym: "Lam", color: I3D_COLOR.probe }));
      return [...out, ...i3dRings(T, sites, radius)];
    },
  },
];

// ---------------------------------------------------------------------------------------------------
// 3. magnetic-lattice/index.html (precomputed frames of simulate.py)
// ---------------------------------------------------------------------------------------------------
const mlCases = (get: LabGetter, nudge: number): Any[] => {
  const R = get<Any>("ringExperiment");
  return nudge >= 0.5 ? R.smallerCases : R.cases;
};
const nudgeParam = choice("nudge", "nudge: starting outward nudge", ["300 km nudge", "30 km nudge"], 0);
interface RingPose {
  label: string;
  positions: P3[];
  errorPct: number | null;
  minGapKm: number | null;
  lagUsPerHour: number | null;
  orbit: number;
  limit: number;
}
/** His getPose(simulation) at his `time` (animation.js:117): the stored frames blended as his page does. */
export const mlPose = (get: LabGetter, run: number, nudge: number, time: number) =>
  inPage<RingPose>(
    get,
    ML,
    `const sims=a.nudge?experiment.smallerCases:experiment.cases,sim=sims[a.run],t0=time;
     const limit=Math.max(...sims.map(item=>item.summary.endOrbits));
     time=Math.min(limit,a.time);const f=getPose(sim);time=t0;
     return {label:sim.label,positions:f.positions,errorPct:f.errorPct,minGapKm:f.minGapKm,lagUsPerHour:f.lagUsPerHour,orbit:f.orbit,limit};`,
    { run, nudge, time },
  );

const mlDefs: PlotDef[] = [
  {
    id: "ml-ring-case",
    title: "Magnetic lattice test · the ring in each case",
    topics: ["time-ring"],
    source: { file: RING_DATA, lines: [1, 1] },
    calls:
      "getPose(ringExperiment[nudge ? 'smallerCases' : 'cases'][run]) at his time (his time slider; with play, 0.75 orbits per second up to the longest run, as his tick()): {positions, errorPct, minGapKm, lagUsPerHour, orbit}; ringExperiment.nominal, .clock",
    extraScripts: [RING_DATA],
    pages: [ML],
    animate: true,
    params: [
      choice(
        "run",
        "run: case (his three side-by-side panels)",
        ["Gravity alone", "Jupiter-scale dipoles", "Idealized feedback"],
        0,
      ),
      nudgeParam,
      { id: "time", label: "time (reference orbits)", min: 0, max: 18, step: 0.01, value: 0 },
      playParam(),
    ],
    axes: {
      x: { label: "x (ring radii)", range: [-1.6, 1.6] },
      y: { label: "y (ring radii)", range: [-1.6, 1.6] },
    },
    note: "His page loads paused at orbit 0; play advances 0.75 reference orbits per second and stops at the longest run's end. The pose is his getPose(), which blends neighbouring stored frames linearly (rotating view).",
    series: (get, p, t) => {
      const R = get<Any>("ringExperiment");
      const f0 = mlPose(get, Math.round(p.run), Math.round(p.nudge), p.time);
      const f = playing(p) ? mlPose(get, Math.round(p.run), Math.round(p.nudge), p.time + 0.75 * t) : f0;
      const run = { label: f.label };
      const bodies: P3[] = f.positions;
      return [
        pts("Nominal positions", R.nominal, 3),
        pts(
          `${run.label}: 7 lattices · spacing error ${sig(f.errorPct ?? Number.NaN, 3)}%, closest gap ${sig(f.minGapKm ?? Number.NaN, 6)} km`,
          bodies.slice(0, R.bodyCount),
          8,
        ),
        pts(`Central mass (${R.centralMassRatio} to 1)`, bodies.slice(R.bodyCount), 11),
        pts(
          `Gap clock ${sig(f.lagUsPerHour ?? Number.NaN, 5)} µs/h at orbit ${sig(f.orbit, 4)}`,
          [R.clock],
          5,
          {
            sym: "Lam",
          },
        ),
      ];
    },
  },
  ...(
    [
      ["ml-spacing-drift", 0, 8.615613435705503, 1000],
      ["ml-spacing-drift-30km", 1, 18, 100],
    ] as const
  ).map(
    ([id, nudge, limit, top]): PlotDef => ({
      id,
      title: `How far the spacing drifts · ${nudge ? "30" : "300"} km nudge`,
      topics: ["time-ring"],
      source: { file: RING_DATA, lines: [1, 1] },
      calls: `ringExperiment.${nudge ? "smallerCases" : "cases"}[k].frames.map(f => [f.orbit, max(f.errorPct, minimumPct)]), .summary.endOrbits; axes: 0…limit, minimumPct…maximumPct as his selectExperiment() sets them`,
      extraScripts: [RING_DATA],
      // his chart's bounds for this nudge (animation.js:66-67; the test reads them from his page)
      axes: {
        x: { label: "reference orbits", range: [0, limit] },
        y: { label: "spacing error (%)", scale: "log", range: [0.01, top] },
      },
      note: "Errors below 0.01% are drawn at 0.01%, the floor of his chart (animation.js minimumPct). His nudge menu picks this plot or its 30 km / 300 km twin.",
      series: (get) =>
        mlCases(get, nudge).map((run: Any) =>
          xy(
            `${run.label}, ends at ${sig(run.summary.endOrbits, 5)} orbits`,
            run.frames.map((f: Any) => f.orbit),
            run.frames.map((f: Any) => Math.max(f.errorPct, 0.01)),
          ),
        ),
    }),
  ),
];

// ---------------------------------------------------------------------------------------------------
// 4. magnetic-lattice/outside-field.html
// ---------------------------------------------------------------------------------------------------
const OF_GRID = 97;
const OF_HALF = 3.25;
const ofSources = (ring: boolean) => (ring ? "ringViews[a.i]" : "arrayBodies");
const ofLength = (ring: boolean) => (ring ? "radiusM" : "AU");
/** His time in orbits: the time slider, and with play 0.8 orbits per second up to 18 (his tick()). */
const ofTime = (p: Any, t: number) => (playing(p) ? Math.min(18, (p.time ?? 0) + 0.8 * t) : (p.time ?? 0));
/** His frame index for that time (draw(): min(ringViews.length − 1, round(time·48))). */
const ofFrame = (p: Any, t: number) => Math.round(ofTime(p, t) * 48);
const sourcesParam = choice("sources", "sources", ["All masses", "Planet-sized lattices"], 0);
/** His #probe select (fixedProbes[mode], default 2), shared by his map and profile. */
const ofProbeParam = (ring: boolean): Param => {
  const probes = ring ? [1.25, 1.5, 2, 3] : [0, 0.5, 1.25, 2, 3];
  const unit = ring ? "R" : "AU";
  return choice(
    "probe",
    "probe: probe clock",
    probes.map((v) => (v === 0 ? "Empty center" : `${v} ${unit}`)),
    probes.indexOf(2),
  );
};
const ofTimeParams: Param[] = [
  { id: "time", label: "time (orbits)", min: 0, max: 18, step: 0.01, value: 0 },
  playParam(),
];
/** His colour cap for a mode and component: drawMap() writes it into #ramp-max (outside-field.js:117, :170). */
export const ofCap = (get: LabGetter, ring: boolean, lattices: boolean) =>
  memo(get, `pg-of-cap-${ring}-${lattices}`, () =>
    Number(
      inPage<string>(
        get,
        OF,
        `const m0=mode;mode=a.ring?'ring':'array';drawMap(a.ring?ringViews[0]:arrayBodies,a.lattices?'lattices':'total',2,'pg-cap');
         const text=$('ramp-max').textContent;mode=m0;lastMapKey=null;draw();return text;`,
        { ring, lattices },
      ).replace(/[^0-9.]/g, ""),
    ),
  );

function ofMap(ring: boolean): PlotDef {
  const unit = ring ? "R" : "AU";
  // his raster samples cell centres: ((col + .5)/97·2 − 1)·3.25
  const c0 = -OF_HALF + OF_HALF / OF_GRID;
  return {
    id: ring ? "of-ring-map" : "of-array-map",
    title: ring
      ? "Clocks outside the lattice · one orbiting ring"
      : "Clocks outside the lattice · interplanetary lattice",
    topics: [ring ? "time-ring" : "planetary-lattice"],
    source: { file: `${ML_DIR}/outside-field.js`, lines: [112, 140] },
    calls: ring
      ? "lagAt(x, y, ringViews[round(48·time)], radiusM)[sources ? 'lattices' : 'total'] at his 97 × 97 cell centres; colour 0…cap from his drawMap() (#ramp-max); time = his time slider, 0.8 orbits per second with play; his drawMap() marks: ringViews bodies, the 1 R circle, the two dashed axes, the clock at (fixedProbes.ring[probe], 0)"
      : "lagAt(x, y, arrayBodies, AU)[sources ? 'lattices' : 'total'] at his 97 × 97 cell centres; colour 0…cap from his drawMap() (#ramp-max); his drawMap() marks: arrayCenters (filled when z = 0, else hollow), the two dashed axes, the clock at (fixedProbes.array[probe], 0)",
    pages: [OF],
    ...(ring ? { animate: true } : {}),
    params: [sourcesParam, ofProbeParam(ring), ...(ring ? ofTimeParams : [])],
    axes: {
      x: { label: `x (${unit})`, range: [-OF_HALF, OF_HALF] },
      y: { label: `y (${unit})`, range: [-OF_HALF, OF_HALF] },
    },
    note: `The colour is his ns/h on his linear scale from 0 to his cap (values above the cap take the top colour, as his ramp does).${ring ? " Inside the ring's outer edge his map is blank, and so is this one. His page loads paused at orbit 0." : ""}`,
    series: (get, p, t) => {
      const i = ring ? ofFrame(p, t) : 0;
      const lattices = p.sources >= 0.5;
      const cap = ofCap(get, ring, lattices);
      const r = inPage<{
        v: (number | null)[];
        bodies: number[][];
        centers: number[][];
        orbit: number;
        n: number;
        probe: number;
      }>(
        get,
        OF,
        `const src=${ofSources(ring)},k=a.lattices?'lattices':'total',v=[],n=raster.width;
         for(let j=0;j<n;j++)for(let i=0;i<n;i++){
           const x=((i+.5)/n*2-1)*visualRadius,y=((j+.5)/n*2-1)*visualRadius;
           v.push(${ring ? "Math.hypot(x,y)<outerEdge?null:" : ""}lagAt(x,y,src,${ofLength(ring)})[k]);}
         return {v,bodies:src,centers:arrayCenters,orbit:${ring ? "ring.frames[Math.min(ringViews.length-1,a.i)].orbit" : "0"},n,
           probe:fixedProbes.${ring ? "ring" : "array"}[a.probe]};`,
        { i, lattices, probe: Math.round(p.probe ?? 0) },
      );
      const v = Float32Array.from(r.v, (q) => (typeof q === "number" ? q : Number.NaN));
      const small = r.bodies.filter((b) => b[3] === 1);
      const big = r.bodies.filter((b) => b[3] !== 1);
      // his drawMap() marks: in array mode the 12 ring centres only (hollow when off the z = 0 slice)
      const inSlice = r.centers.filter((c) => c[2] === 0);
      const offSlice = r.centers.filter((c) => c[2] !== 0);
      const marks: Series[] = [
        path(
          "Axis y = 0",
          [
            [-OF_HALF, 0],
            [OF_HALF, 0],
          ],
          { dashed: true },
        ),
        path(
          "Axis x = 0",
          [
            [0, -OF_HALF],
            [0, OF_HALF],
          ],
          { dashed: true },
        ),
        ...(ring
          ? [
              path(
                "Ring radius (1 R)",
                lin(0, 2 * Math.PI, 97).map((a) => [Math.cos(a), Math.sin(a)]),
              ),
            ]
          : []),
        pts(`Clock at ${r.probe} ${unit}`, [[r.probe, 0]], 7),
      ];
      const map: Series = {
        kind: "heatmap",
        label: `clock lag (ns/h), ${lattices ? "Planet-sized lattices" : "All masses"}, colour 0 to ${cap.toLocaleString("en-US")}+ ns/h${ring ? ` · ${ofTime(p, t).toFixed(2)} orbits` : ""}`,
        sym: "Lam",
        nx: r.n,
        ny: r.n,
        x: [c0, -c0],
        y: [c0, -c0],
        v,
        range: [0, cap],
      };
      if (!ring)
        return [
          map,
          pts(
            `Ring centres in the slice (${inSlice.length})`,
            inSlice.map((c) => [c[0] ?? 0, c[1] ?? 0]),
            5,
          ),
          pts(
            `Ring centres off the slice, projected (${offSlice.length})`,
            offSlice.map((c) => [c[0] ?? 0, c[1] ?? 0]),
            5,
          ),
          ...marks,
        ];
      return [
        map,
        pts(
          `Lattices (${small.length})`,
          small.map((b) => [b[0] ?? 0, b[1] ?? 0]),
          6,
        ),
        pts(
          `Central mass (${big.length})`,
          big.map((b) => [b[0] ?? 0, b[1] ?? 0]),
          9,
        ),
        ...marks,
      ];
    },
  };
}

/** His drawProfile decade bounds per mode and frame, kept by `series` for `axisRange`. */
const ofBounds = new Map<string, [number, number]>();
const ofBoundsKey = (ring: boolean, p: Any, t: number) =>
  `${ring}:${ring ? Math.min(864, ofFrame(p, t)) : 0}:${p.detail ?? 1}`;

function ofProfile(ring: boolean): PlotDef {
  const unit = ring ? "R" : "AU";
  return {
    id: ring ? "of-ring-profile" : "of-array-profile",
    title: ring
      ? "Clocks outside the lattice · one orbiting ring: rates along the probe line"
      : "Clocks outside the lattice · interplanetary lattice: rates along the probe line",
    topics: [ring ? "time-ring" : "planetary-lattice"],
    source: { file: `${ML_DIR}/outside-field.js`, lines: [172, 214] },
    calls: ring
      ? "lagAt(r, 0, ringViews[round(48·time)], radiusM).{total, lattices} for 119·detail + 1 r from outerEdge to 3.25 (his 120 at 1×); fixedProbes.ring[probe]; fmt() readouts; time = his time slider, 0.8 orbits per second with play"
      : "lagAt(r, 0, arrayBodies, AU).{total, lattices} for 119·detail + 1 r from 0 to 3.25 (his 120 at 1×); fixedProbes.array[probe]; fmt() readouts",
    pages: [OF],
    ...(ring ? { animate: true } : {}),
    params: [ofProbeParam(ring), ...(ring ? ofTimeParams : []), RESOLUTION],
    // his decade bounds (drawProfile), recomputed each frame: floor of the smallest lattice-only lag to ceil of the largest total
    axisRange: (p, t) => {
      const y = ofBounds.get(ofBoundsKey(ring, p, t));
      return y ? { y } : {};
    },
    axes: {
      x: {
        label: `distance from center (${unit})`,
        sym: "r",
        range: ring ? [1.0232, OF_HALF] : [0, OF_HALF],
      },
      y: {
        label: "clock lag per hour",
        sym: "Lam",
        unit: "ns/h",
        scale: "log",
        range: ring ? [100, 100000] : [1, 1000],
      },
    },
    series: (get, p, t) => {
      const r = inPage<{
        r: number[];
        total: (number | null)[];
        lattices: (number | null)[];
        at: number;
        probe: { total: number; lattices: number };
        text: string[];
        lo: number;
        hi: number;
      }>(
        get,
        OF,
        `const src=${ofSources(ring)},start=${ring ? "outerEdge" : "0"},r=[],total=[],lattices=[];
         for(let i=0;i<a.n;i++){const x=start+(3.25-start)*i/(a.n-1),v=lagAt(x,0,src,${ofLength(ring)});r.push(x);total.push(v.total);lattices.push(v.lattices);}
         const at=fixedProbes.${ring ? "ring" : "array"}[a.probe],probe=lagAt(at,0,src,${ofLength(ring)}),m0=mode;mode=${ring ? "'ring'" : "'array'"};
         const text=[fmt(probe.total),fmt(probe.lattices),at===0?'Empty center':fmt(at*frameLengths[mode]/1000,0)+' km from center'];mode=m0;
         const lo=10**Math.floor(Math.log10(Math.min(...lattices))),hi=10**Math.ceil(Math.log10(Math.max(...total)));
         return {r,total,lattices,at,probe,text,lo,hi};`,
        { i: ring ? Math.min(864, ofFrame(p, t)) : 0, probe: Math.round(p.probe), n: detailed(p, 120) },
      );
      ofBounds.set(ofBoundsKey(ring, p, t), [r.lo, r.hi]);
      const keep = (y: (number | null)[]) =>
        r.r.map((x, i) => [x, y[i] ?? Number.NaN]).filter((q) => Number.isFinite(q[1]) && (q[1] ?? 0) > 0);
      return [
        path("All masses", keep(r.total), { sym: "Lam" }),
        path("Lattices only", keep(r.lattices), { dashed: true }),
        dots(
          `Clock at ${r.at} ${unit} (${r.text[2]}): ${r.text[0]} ns/h, of which lattices ${r.text[1]} ns/h`,
          [r.at, r.at],
          [r.probe.total, r.probe.lattices],
        ),
      ];
    },
  };
}

const ofDefs: PlotDef[] = [ofMap(true), ofProfile(true), ofMap(false), ofProfile(false)];

// ---------------------------------------------------------------------------------------------------
// 7. temporal-field-lab/level-8.html (its script only formats calls into the lab globals)
// ---------------------------------------------------------------------------------------------------
const L8_JS = `${TFL_DIR}/level-8.js`;
const holeParams = [
  { id: "mass", label: "black-hole mass (10⁹ solar masses)", min: 0.001, max: 100, step: 0.001, value: 10 },
  { id: "spin", sym: "spin" as const, label: "spin a", min: 0, max: 0.998, step: 0.001, value: 0.6 },
  { id: "inclination", label: "inclination (°)", min: 0, max: 45, step: 0.5, value: 12 },
];
const SETUP_CALL =
  "data = levelEight.setup({mass: mass·1e9, spin, inclination, limit: 0.006, margin: 1, hover: 2.2, near: 0.5, far: 365.25, rider: 0})";
/** levelEight.setup with his page defaults for the inputs that have no slider here (level-8.js:46). */
export const l8Data = (get: LabGetter, p: Any): Any =>
  memo(get, `pg-l8-${p.mass ?? 10}/${p.spin ?? 0.6}/${p.inclination ?? 12}`, () =>
    get<Any>("levelEight").setup({
      mass: (p.mass ?? 10) * 1e9,
      spin: p.spin ?? 0.6,
      inclination: p.inclination ?? 12,
      limit: 0.006,
      margin: 1,
      hover: 2.2,
      near: 0.5,
      far: 365.25,
      rider: 0,
    }),
  );
const PLACEMENTS = ["site", "cavity", "rider"] as const;
const L8_SCOPES = [
  "Level 1 · One chamber",
  "Level 2 · Cube",
  "Level 3 · Chamber network",
  "Level 4 · Planet",
  "Level 5 · Binary",
  "Level 6 · Planet ring",
  "Level 7 · Twelve rings",
  "Level 8 · Hollow galactic cluster",
  "Level 8 · Black-hole comparison",
];
/** His #inspection-level menu (opens on Level 1); index 8 is his 'hole' scope (usesHole()). */
const scopeParam = choice("scope", "scope: his “Read clocks at” menu", L8_SCOPES, 0);
const usesHole = (p: Any) => Math.round(p.scope ?? 0) === 8;
const ROLES = ["held", "near", "free", "driven"] as const;
const PRESETS = ["baseline", "compact", "wide"] as const;
const TIDES = [0.003, 0.006, 0.01, 0.03] as const;
const l8Embedded = (get: LabGetter, placement: string, galactic: boolean): Any =>
  memo(get, `pg-l8-embedded-${placement}-${galactic}`, () =>
    get<Any>("levelEight").embedded(l8Data(get, {}), placement, 0, galactic),
  );
const index = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

const l8Defs: PlotDef[] = [
  {
    id: "l8-black-hole-readings",
    title: "Level 8 · Black-hole comparison: the clocks",
    topics: ["ring-array", "black-hole-clocks"],
    source: { file: L8_JS, lines: [119, 140] },
    calls: `${SETUP_CALL}; r = levelEight.readings(data, 0); levelEight.join(r.{edge, core, hover, formation, ring, probe8, nearby}, levelEight.galaxy(0).potential); r.whiteDwarf, r.neutron`,
    params: holeParams,
    axes: {
      x: { label: "clock (in his table order)" },
      y: { label: "seconds lost per second, against infinity", sym: "Lam", scale: "log" },
    },
    note: "The galactic background is included, as his 'Include modeled galactic background' box is ticked by default.",
    series: (get, p) => {
      const E = get<Any>("levelEight");
      const r = E.readings(l8Data(get, p), 0);
      const bg = E.galaxy(0).potential;
      const rows: [string, number | null][] = [
        ["Free probe near the stability boundary", r.edge === null ? null : E.join(r.edge, bg)],
        ["Standing on the Level 7 core", r.core === null ? null : E.join(r.core, bg)],
        ["Clock hovering beside the black hole", r.hover === null ? null : E.join(r.hover, bg)],
        ["Level 8 formation center", r.formation === null ? null : E.join(r.formation, bg)],
        ["Nested Level 6 central body", r.ring === null ? null : E.join(r.ring, bg)],
        ["Free probe at 8 GM/c²", r.probe8 === null ? null : E.join(r.probe8, bg)],
        ["Nearby held clock", r.nearby === null ? null : E.join(r.nearby, bg)],
        ["White dwarf surface", r.whiteDwarf],
        ["Neutron-star surface", r.neutron],
      ];
      return rows.flatMap(([name, loss], i) =>
        typeof loss === "number" && loss > 0
          ? [dots(`${i + 1} · ${name} ${sig(loss, 5)}`, [i + 1], [loss], 7)]
          : [],
      );
    },
  },
  {
    id: "l8-level-readings",
    title: "Clock Tuning Lab · readings for levels 1–7",
    topics: ["ring-array"],
    source: { file: L8_JS, lines: [144, 175] },
    calls:
      "levelEight.inspection(level, 0, 'baseline', data.far, true, 1).clocks[0..3].loss, .held; data = levelEight.setup(his defaults)",
    params: [
      choice("level", "level: his “Read clocks at” menu", L8_SCOPES.slice(0, 7), 1, [1, 2, 3, 4, 5, 6, 7]),
    ],
    axes: {
      x: { label: "clock (in his table order)" },
      y: { label: "lag per hour, against infinity", sym: "Lam", unit: "s/h", scale: "log" },
    },
    note: "s/h is his fractional loss × 3600. Baseline layout, original chamber, 1 T dipole: his defaults.",
    series: (get, p) => {
      const level = Math.round(p.level);
      const insp = memo(get, `pg-l8-inspection-${level}`, () =>
        get<Any>("levelEight").inspection(level, 0, "baseline", l8Data(get, {}).far, true, 1, undefined),
      );
      if (!insp) return [dots("Layout has overlapping chamber envelopes", [1], [1e-30], 1)];
      const names = [insp.held, "Nearby held clock", "Far held clock", "Driven clock near the exterior"];
      return names.flatMap((name: string, i: number) => {
        const loss = insp.clocks[i]?.loss;
        return typeof loss === "number" && loss > 0
          ? [dots(`${name} ${(3600 * loss).toExponential(3)} s/h`, [i + 1], [3600 * loss], 7)]
          : [];
      });
    },
  },
  {
    id: "l8-ledger",
    title: "One clock, from the chamber up",
    topics: ["ring-array"],
    source: { file: L8_JS, lines: [207, 218] },
    calls:
      "levelEight.embedded(data, ['site','cavity','rider'][placement], 0, galaxy = 1).ledger[k].{total, increment}: every row with the black-hole scope, the rows before row 8 otherwise (his updateLedger, by scope)",
    heavy: true,
    params: [
      choice(
        "placement",
        "placement: his “Clock location” menu",
        ["Magnet surface at a lattice site", "Hollow planet center", "Moving sphere at a lattice site"],
        0,
      ),
      scopeParam,
    ],
    axes: {
      x: { label: "ledger row (chamber parts → black-hole orbit)" },
      y: { label: "lag per hour", sym: "Lam", unit: "s/h", scale: "log" },
    },
    note: "s/h is his fractional loss × 3600, against a reference at infinity. The binary row (5) is a side branch with no increment of its own.",
    series: (get, p) => {
      const e = l8Embedded(get, pick(PLACEMENTS, p.placement), true);
      const all: Any[] = e.ledger;
      const rows: Any[] = usesHole(p)
        ? all
        : all.slice(
            0,
            all.findIndex((row) => row.name.startsWith("8")),
          );
      const inc = rows
        .map((row, i) => [i + 1, row.increment === null ? Number.NaN : 3600 * row.increment])
        .filter((q) => (q[1] ?? 0) > 0);
      return [
        xy(
          `Running total, ends at ${sig(3600 * (rows.at(-1)?.total ?? Number.NaN), 5)} s/h`,
          index(rows.length),
          rows.map((row) => 3600 * row.total),
          { sym: "Lam" },
        ),
        pts("Added by each row", inc, 6),
        dots(
          `Row 1 · ${rows[0].name} ${(3600 * rows[0].total).toExponential(4)} s/h`,
          [1],
          [3600 * rows[0].total],
          4,
        ),
      ];
    },
  },
  {
    id: "l8-tuning",
    title: "Tune clock rates at every level",
    topics: ["ring-array"],
    source: { file: L8_JS, lines: [239, 247] },
    calls:
      "levelEight.tuning(data, level, 0, preset, ['held','near','free','driven'][role], true).loss for preset baseline, compact, wide and level 1–7, or 1–8 with the black-hole scope (his updateTuning)",
    heavy: true,
    params: [
      choice(
        "role",
        "role: his “Compare” menu",
        ["Held surface or center", "Held nearby", "Free circular comparison", "Driven clock"],
        0,
      ),
      scopeParam,
    ],
    axes: {
      x: { label: "level" },
      y: { label: "lag per hour, against infinity", sym: "Lam", unit: "s/h", scale: "log" },
    },
    note: "s/h is his fractional loss × 3600. A layout he leaves unresolved at a level has no point.",
    series: (get, p) => {
      const role = pick(ROLES, p.role);
      const table = memo(get, `pg-l8-tuning-${role}`, () =>
        index(8).map((level) =>
          PRESETS.map(
            (preset) =>
              get<Any>("levelEight").tuning(l8Data(get, {}), level, 0, preset, role, true)?.loss ?? null,
          ),
        ),
      );
      const names = ["Baseline layout", "Closer / denser layout", "Wider layout"];
      const levels = usesHole(p) ? 8 : 7;
      return PRESETS.flatMap((_, k) => {
        const P = table
          .slice(0, levels)
          .map((row, i) => [i + 1, row[k] === null ? Number.NaN : 3600 * row[k]])
          .filter((q) => (q[1] ?? 0) > 0);
        return P.length ? [pts(names[k] ?? "", P, 7 - k)] : [];
      });
    },
  },
  {
    id: "l8-alternates",
    title: "Alternate Levels 6 and 7",
    topics: ["time-ring", "ring-array"],
    source: { file: L8_JS, lines: [281, 296] },
    calls:
      "clockDesigns.alternatives(0, [0.003, 0.006, 0.01, 0.03][tide], planet, core is 'compact').{basePlanet, planet, baseSurface, surface, center}; planet = levelEight.embedded(data, 'site', 0, true).ledger row 4 total",
    heavy: true,
    params: [
      choice("tide", "tide: his “Maximum tide” menu", ["0.3%", "0.6%", "1%", "3%"], 3),
      choice("core", "core: his “Level 7 core” menu", ["Same-mass white dwarf", "Original radius"], 0),
    ],
    axes: {
      x: { label: "level", range: [5.5, 7.5] },
      y: { label: "lag per hour, against infinity", sym: "Lam", unit: "µs/h", scale: "log" },
    },
    note: "µs/h is his fractional loss × 3600 × 1e6.",
    series: (get, p) => {
      const budget = pick(TIDES, p.tide);
      const compact = p.core < 0.5;
      const designs: Any[] = memo(get, `pg-l8-alternates-${budget}-${compact}`, () => {
        const planet = l8Embedded(get, "site", true).ledger.find((row: Any) =>
          row.name.startsWith("4"),
        ).total;
        return get<Any>("clockDesigns").alternatives(0, budget, planet, compact);
      });
      const u = 3600e6;
      const series = (label: string, key: string) => {
        const P = designs
          .map((d) => [d.level, typeof d[key] === "number" ? d[key] * u : Number.NaN])
          .filter((q) => (q[1] ?? 0) > 0);
        return P.length
          ? [pts(`${label}: ${P.map((q) => `L${q[0]} ${sig(q[1] ?? 0, 5)}`).join(", ")}`, P, 7)]
          : [];
      };
      return [
        ...series("Baseline planet clock", "basePlanet"),
        ...series("Alternate planet clock", "planet"),
        ...series("Baseline central surface", "baseSurface"),
        ...series("Alternate central surface", "surface"),
        ...series("Alternate core center", "center"),
      ];
    },
  },
  {
    id: "l8-hollow-cluster",
    title: "A hollow galaxy of orbiting modules",
    topics: ["held-structures", "ring-array"],
    source: { file: L8_JS, lines: [298, 318] },
    calls:
      "c = clockDesigns.cluster({suns: 1e12, radius: clockDesigns.PC·radius, hole: hole/100, unit, beta: 0}); 3600·c.loss(r) on 159·detail + 1 log-spaced r; c.atCenter, c.outer, c.far",
    params: [
      {
        id: "radius",
        sym: "r",
        label: "outer radius (pc)",
        min: 0.00000001,
        max: 1000000000,
        step: 0.00000001,
        value: 15000,
      },
      { id: "hole", label: "inner edge (% of outer radius)", min: 0.01, max: 30, step: 0.01, value: 1 },
      choice(
        "unit",
        "unit: his “Orbital unit” menu",
        ["Original chamber", "Level 4 planet", "Level 7 formation"],
        7,
        [1, 4, 7],
      ),
      RESOLUTION,
    ],
    axes: {
      x: { label: "distance from center", sym: "r", unit: "pc", scale: "log" },
      y: { label: "held clock lag per hour", sym: "Lam", unit: "ms/h" },
    },
    note: "ms/h is his fractional loss × 3600 × 1000. Total mass stays at his default 10¹² solar masses. The held chamber at the centre is a line (its distance is 0, off a log axis).",
    series: (get, p) => {
      const D = get<Any>("clockDesigns");
      const R = D.PC * p.radius;
      const c = D.cluster({ suns: 1e12, radius: R, hole: p.hole / 100, unit: Math.round(p.unit), beta: 0 });
      if (!c.valid)
        return [dots("Inside his radial-stability screen: no supported clock result", [p.radius], [0], 1)];
      const u = 3600e3;
      const rs = log(c.inner / 3, 10 * R, detailed(p, 160));
      return [
        xy(
          "Held clock at distance r",
          rs.map((r) => r / D.PC),
          rs.map((r) => c.loss(r) * u),
          { sym: "Lam" },
        ),
        {
          kind: "hline",
          label: `Held chamber at the center ${sig(c.atCenter * u, 5)} ms/h`,
          y: c.atCenter * u,
        },
        dots(
          `Outer edge ${sig(c.outer * u, 5)} · 10 × radius ${sig(c.far * u, 5)} ms/h`,
          [p.radius, 10 * p.radius],
          [c.outer * u, c.far * u],
        ),
      ];
    },
  },
  {
    id: "l8-scene-3d",
    title: "Level 8 in 3D · twelve formations around the black hole",
    topics: ["ring-array", "black-hole-clocks"],
    source: { file: L8_JS, lines: [402, 432] },
    calls: `${SETUP_CALL}; levelEight.centers(data, cycle·j/(m − 1)) tracks, m = 90·4·detail + 1 (his 91 samples are every 4th); t = his phase slider (0–1000) × cycle/1000, advancing a cycle per 10 s with play (his tick()); orbitLab.scale(data.nearDirection, data.nearDistance)`,
    dims: 3,
    animate: true,
    params: [
      ...holeParams.slice(1),
      { id: "phase", label: "phase (0–1000 of one cycle)", min: 0, max: 1000, step: 1, value: 0 },
      playParam(),
      RESOLUTION,
    ],
    axisRange: cubeRange("l8-scene-3d"),
    axes: {
      x: { label: "x", unit: "light-days" },
      y: { label: "y", unit: "light-days" },
      z: { label: "z", unit: "light-days" },
    },
    note: "Light-days are his metres ÷ fieldLab.LIGHT_DAY. His page loads paused at phase 0; play runs one cycle per 10 s, as his tick(). The three axes share one range, as his camera does. His black hole is a dark disc; it is drawn here in his label colour.",
    series: (get, p, t) => {
      const E = get<Any>("levelEight");
      const LD: number = get<Any>("fieldLab").LIGHT_DAY;
      const s = l8Data(get, { ...p, mass: 10 });
      const m = detailed(p, 361);
      const tracks = memo(get, `pg-l8-tracks-${p.spin}/${p.inclination}/${m}`, () => {
        const frames: P3[][] = Array.from({ length: m }, (_, j) =>
          E.centers(s, (j / (m - 1)) * s.geodesic.cycle),
        );
        return index(12).map((i) => frames.map((f) => (f[i - 1] ?? []).map((v) => v / LD)));
      });
      const u = playing(p) ? (p.phase / 1000 + t / 10) % 1 : p.phase / 1000;
      const now: P3[] = E.centers(s, u * s.geodesic.cycle);
      const receiver: P3 = get<Any>("orbitLab").scale(s.nearDirection, s.nearDistance);
      const near = receiver.map((v) => v / LD);
      cube("l8-scene-3d", p, [...tracks, [near]]);
      return [
        ...tracks.map((track, i) => path(`Track ${i + 1}`, track, { color: "#6390b4" })),
        pts(
          `12 Level 7 formations · cycle ${sig(s.geodesic.cycle / E.YEAR, 4)} years`,
          now.map((q) => q.map((v) => v / LD)),
          6,
          { color: "#adcfe8" },
        ),
        pts("Black hole", [[0, 0, 0]], 10, { color: "#ffd486" }),
        pts("Nearby held clock", [near], 5, { sym: "Lam", color: "#f1bce9" }),
      ];
    },
  },
  {
    id: "l8-tide-check",
    title: "How close can the full formation go? · stored tide checks",
    topics: ["ring-array"],
    source: { file: L8_CHECKS, lines: [1, 148] },
    calls:
      "levelEightChecks[k].{limit, result.fine.worstSpacing, result.coarse.worstSpacing}; levelEight.retained(result)",
    extraScripts: [L8_CHECKS],
    axes: {
      x: { label: "tide limit (%)" },
      y: { label: "largest neighbor drift (%)", scale: "log" },
    },
    note: "The stored rows are his finished runs for 10 billion solar masses, spin 0.6, inclination 12°. Their radii (4.665e15 m at 0.6%) differ from levelEight.setup() with the same inputs (5.12e15 m); both are shown as he stores them.",
    series: (get) => {
      const E = get<Any>("levelEight");
      const rows: Any[] = get<Any>("levelEightChecks");
      const kept = rows.filter((r) => E.retained(r.result));
      const lost = rows.filter((r) => !E.retained(r.result));
      const P = (list: Any[], k: "fine" | "coarse") =>
        list.map((r) => [100 * r.limit, 100 * r.result[k].worstSpacing]);
      return [
        path("Coarse run", P(rows, "coarse"), { dashed: true }),
        path("Refined run", P(rows, "fine")),
        ...(kept.length ? [pts(`Kept its spacing (${kept.length})`, P(kept, "fine"), 7)] : []),
        ...(lost.length ? [pts(`Lost its spacing (${lost.length})`, P(lost, "fine"), 7)] : []),
      ];
    },
  },
  {
    id: "l8-tide-check-lag",
    title: "How close can the full formation go? · clock lag at each stored radius",
    topics: ["ring-array"],
    source: { file: L8_CHECKS, lines: [1, 148] },
    calls: "levelEightChecks[k].{limit, lag, radius}",
    extraScripts: [L8_CHECKS],
    axes: {
      x: { label: "tide limit (%)" },
      y: { label: "formation clock lag per hour", sym: "Lam", unit: "s/h" },
    },
    note: "s/h is his stored fractional lag × 3600.",
    series: (get) => {
      const rows: Any[] = get<Any>("levelEightChecks");
      const P = rows.map((r) => [100 * r.limit, 3600 * r.lag]);
      return [
        path("Stored tide checks", P, { sym: "Lam" }),
        pts(`Radii ${rows.map((r) => r.radius.toExponential(3)).join(", ")} m`, P, 6),
      ];
    },
  },
  {
    id: "l8-passing-well-trace",
    title: "The passing well on a nearby clock",
    topics: ["ring-array", "wells-and-waves"],
    source: { file: L8_JS, lines: [435, 443] },
    calls:
      "his sampleTrace() with #trace-window = pass (window 0) or orbit (window 1): trace.values = 3600·(1 − levelEight.surfaceLoss(data, p))·levelEight.localContribution(data, levelEight.centers(data, offset + width·i/512), p), trace.width",
    pages: [L8],
    params: [choice("window", "window: his trace-window menu", ["Closest passage", "One polar cycle"], 0)],
    axes: {
      x: {
        label: "time: hours for the closest passage, years (levelEight.YEAR) for one polar cycle",
        sym: "t",
      },
      y: { label: "added lag from passing formations", sym: "Lam", unit: "µs/h" },
    },
    note: "µs/h is his s/h × 1e6; the 513 samples and the window width are read from his page after his sampleTrace() runs. Time 0 is the closest passage (one pass) or the start of the orbit.",
    series: (get, p) => {
      const short = p.window < 0.5;
      const tr = memo(get, `pg-l8-trace-${short}`, () =>
        inPage<{ values: number[]; width: number; note: string }>(
          get,
          L8,
          `const w=el('trace-window'),keep=w.value;w.value=a?'pass':'orbit';sampleTrace();
           const out={values:trace.values,width:trace.width,note:el('trace-note').textContent};
           w.value=keep;sampleTrace();return out;`,
          short,
        ),
      );
      const peak = Math.max(...tr.values);
      const swing = peak - Math.min(...tr.values);
      const start = short ? -tr.width / 2 : 0;
      return [
        xy(
          `Peak ${sig(peak * 1e6, 4)} µs/h · swing ${sig(swing * 1e6, 4)} µs/h · ${tr.note.split(". ")[1] ?? ""}`,
          tr.values.map(
            (_, i) => (start + (tr.width * i) / 512) / (short ? 3600 : get<Any>("levelEight").YEAR),
          ),
          tr.values.map((v) => v * 1e6),
          { sym: "Lam" },
        ),
      ];
    },
  },
];

// ---------------------------------------------------------------------------------------------------
// 8. temporal-field-lab/orbits.html (run as a page: it embeds the 3.6 MB integrated-orbit samples)
// ---------------------------------------------------------------------------------------------------
const ORB_JS = `${TFL_DIR}/orbits.js`;
const SYSTEMS = [6, 7, 12] as const;
const LAYOUTS = ["flat", "tilted", "wide", "nested"] as const;
const RATIOS = [0.25, 0.5, 1, 2, 4] as const;
const systemParam = choice(
  "system",
  "system: formation",
  ["Level 6 · Six planets", "Level 6 · Seven planets", "Level 7 · Twelve rings"],
  0,
);
const layoutParam = choice(
  "layout",
  "layout (the nested one is offered for 12 rings only)",
  ["One plane", "Tilted · same radius", "Tilted · staggered radii", "12 tilted rings · 84 nested planets"],
  2,
);
/** His phase slider (0–1000) and Play button (orbits.js:371: one preview per 12 s); his page loads paused at 0. */
const orbPhaseParams: Param[] = [
  { id: "phase", label: "phase (0–1000 of the preview)", min: 0, max: 1000, step: 1, value: 0 },
  playParam(),
];
const orbPhase = (p: Any, t: number) => (playing(p) ? (p.phase / 1000 + t / 12) % 1 : p.phase / 1000);
/** His own rule (orbits.js:37): the nested layout exists for 12 rings only, otherwise he falls back to wide. */
const layoutOf = (p: Any) => {
  const n = pick(SYSTEMS, p.system);
  const kind = pick(LAYOUTS, p.layout);
  return { n, kind: kind === "nested" && n !== 12 ? "wide" : kind };
};

interface GravityRun {
  rows: { name: string; mean: number; span: number | null; values: number[] | null }[];
  seconds: number;
  contact: boolean;
  near: number;
  baselineNear: number;
}
/** His setup() with #system, #layout and #distance set; the three probe traces are copied out. */
export const orbGravity = (get: LabGetter, n: number, kind: string) =>
  memo(get, `pg-orb-gravity-${n}-${kind}`, () =>
    inPage<GravityRun>(
      get,
      ORB,
      `const keep=[el('system').value,el('layout').value,el('distance').value];
       el('system').value=String(a.n);el('layout').value=a.kind;el('distance').value='1';setup();
       const out={rows:state.gravity.map(g=>({name:g.name,mean:g.mean,span:g.span,values:g.values})),
         seconds:state.orbit.duration*state.sys.timeUnit,contact:state.orbit.contact,near:state.near,baselineNear:state.baselineNear};
       el('system').value=keep[0];el('layout').value=keep[1];el('distance').value=keep[2];setup();
       return out;`,
      { n, kind },
    ),
  );

const KERR_PICK =
  "const sys=O.system(a.n),inc=Math.PI*a.inclination/180,b=O.radialBench(sys,a.spin,inc);const g=a.kerr===0?b.physical:a.kerr===1?b.compact:O.kerr(5,a.spin,inc,sys.primaryMass);";
const DRIVEN_RUN =
  "const sys=O.system(a.n);const d=O.rateExperiment(sys,a.outer/100,a.inner/100,a.axes,a.drive,1,'formation',.5);";
const drivenParams = [
  systemParam,
  {
    id: "outer",
    sym: "beta" as const,
    label: "outer speed bound (% of c)",
    min: 0,
    max: 99.9,
    step: 0.1,
    value: 75,
  },
  { id: "inner", label: "inner speed bound (% of c)", min: 0, max: 99.9, step: 0.1, value: 35 },
  choice(
    "axes",
    "axes: tilt / main rate",
    ["¼ · main axis faster", "½", "1 · matched", "2", "4 · tilt axis faster"],
    2,
  ),
  choice("drive", "drive: drive ratio", ["¼ · drive slower", "½", "1 · matched", "2", "4 · drive faster"], 2),
];
const drivenArg = (p: Any) => ({
  n: pick(SYSTEMS, p.system),
  outer: p.outer,
  inner: p.inner,
  axes: pick(RATIOS, p.axes),
  drive: pick(RATIOS, p.drive),
});
const DRIVEN_CALL =
  "d = orbitLab.rateExperiment(orbitLab.system([6, 7, 12][system]), outer/100, inner/100, ratios[axes], ratios[drive], 1, 'formation', 0.5)";
interface DrivenRun {
  motion: number[];
  magnetic: number[];
  window: number;
  mean: number;
  span: number;
  magneticSpan: number;
  maxBeta: number;
  f: number;
  magnetHz: number;
  retarded: boolean;
  settings: Any;
}
export const orbDriven = (get: LabGetter, p: Any) => {
  const a = drivenArg(p);
  return memo(get, `pg-orb-driven-${JSON.stringify(a)}`, () =>
    inPage<DrivenRun>(
      get,
      ORB,
      `${DRIVEN_RUN}return {motion:d.motion,magnetic:d.magnetic,window:d.settings.window,mean:d.mean,span:d.span,
         magneticSpan:d.magneticSpan,maxBeta:d.maxBeta,f:d.f,magnetHz:d.magnetHz,retarded:d.retarded,settings:d.settings};`,
      a,
    ),
  );
};
/** His trace and probe tones (orbits.js:6). */
const ORB_TONES = ["#f4c381", "#9be9cb", "#a9d9fc"];
const ORB_KEYS = [
  "6-flat",
  "6-tilted",
  "6-wide",
  "7-flat",
  "7-tilted",
  "7-wide",
  "12-flat",
  "12-tilted",
  "12-wide",
  "12-nested",
];

const orbDefs: PlotDef[] = [
  {
    id: "orb-gravity-scene",
    title: "Orbit & Frequency Experiments · mutual gravity",
    topics: ["time-ring", "ring-array"],
    source: { file: ORB_JS, lines: [34, 97] },
    calls:
      "orbitLab.integrateFrame(orbitLab.system([6, 7, 12][system]), layout, u).points at u = his phase/1000, advancing a preview per 12 s with play, over the saved preview (integratedOrbits[count-layout]); trails: his trails(), integrateFrame(…, j/(m − 1)).points[i] for every body, m = 96·4·detail + 1 (his 97 samples are every 4th); probes: orbitLab.probes(sys, points, far, state.near)[0, 1] as his render()",
    pages: [ORB],
    dims: 3,
    animate: true,
    params: [systemParam, layoutParam, ...orbPhaseParams, RESOLUTION],
    axisRange: cubeRange("orb-gravity-scene"),
    axes: { x: { label: "x", unit: "km" }, y: { label: "y", unit: "km" }, z: { label: "z", unit: "km" } },
    note: "km is his metres ÷ 1000. His page loads paused at phase 0; play runs the saved preview once per 12 s, as his tick(). The three axes share one range, as his camera does. His far clock (1 light-day out) is off his canvas, so he does not draw it; neither is it drawn here.",
    series: (get, p, t) => {
      const { n, kind } = layoutOf(p);
      const run = orbGravity(get, n, kind);
      const m = detailed(p, 385);
      const trails = memo(get, `pg-orb-trails-${n}-${kind}-${m}`, () =>
        inPage<{ paths: P3[][]; contact: boolean; orbits: number }>(
          get,
          ORB,
          `const sys=O.system(a.n),r=integratedOrbits[sys.count+'-'+a.kind];
           const F=Array.from({length:a.m},(_,j)=>O.integrateFrame(sys,a.kind,j/(a.m-1)).points);
           return {paths:F[0].slice(1).map((_,i)=>F.map(f=>f[i+1])),contact:r.contact,orbits:r.orbits};`,
          { n, kind, m },
        ),
      );
      const now = inPage<{ points: P3[]; probes: P3[] }>(
        get,
        ORB,
        `const sys=O.system(a.n),points=O.integrateFrame(sys,a.kind,a.u).points;
         return {points,probes:O.probes(sys,points,a.far,a.near).slice(0,2).map(q=>q.p)};`,
        { n, kind, u: orbPhase(p, t), near: run.near, far: get<Any>("fieldLab").LIGHT_DAY },
      );
      const points = now.points;
      const planet = n === 12 ? "#b9e7fa" : "#c6f5de";
      cube("orb-gravity-scene", p, [scaled(points, 1e-3), ...trails.paths.map((q) => scaled(q, 1e-3))]);
      return [
        pts(
          `${points.length - 1} bodies · ${trails.contact ? "reached contact" : "no contact"} in ${sig(trails.orbits)} periods tested`,
          scaled(points.slice(1), 1e-3),
          kind === "nested" ? 3 : 7,
          { color: planet },
        ),
        pts("Central mass", scaled(points.slice(0, 1), 1e-3), 10, { color: "#ffdf9e" }),
        ...["Surface clock", "Nearby clock"].map((name, i) =>
          pts(name, scaled([now.probes[i] as P3], 1e-3), 4, { color: ORB_TONES[i] }),
        ),
        ...trails.paths.map((q, i) =>
          path(`Path of body ${i + 1} over the preview`, scaled(q, 1e-3), {
            color: trails.contact ? "#edb489" : "#7ab3cd",
          }),
        ),
      ];
    },
  },
  {
    id: "orb-gravity-trace",
    title: "Orbit & Frequency Experiments · mutual gravity: clock traces",
    topics: ["time-ring", "ring-array"],
    source: { file: ORB_JS, lines: [56, 67] },
    calls:
      "his setup() with #system = [6, 7, 12][system], #layout = layout, #distance = 1 light-day: state.gravity[k].{values, mean, span} (orbitLab.potential at orbitLab.probes for each of the 481 saved frames)",
    pages: [ORB],
    params: [systemParam, layoutParam],
    axes: {
      x: { label: "time in the saved preview", sym: "t", unit: "hours" },
      y: { label: "clock lag, variation around its mean", sym: "Lam", unit: "ns/h" },
    },
    note: "ns/h is his s/h × 1e9. Each line is values − mean, as in his trace; the distant clock uses his steady monopole when the swing is unresolved and then has no line.",
    series: (get, p) => {
      const { n, kind } = layoutOf(p);
      const run = orbGravity(get, n, kind);
      const out: Series[] = [];
      for (const row of run.rows) {
        const label = `${row.name}: mean ${row.mean.toExponential(4)} s/h${row.span === null ? ", steady field only" : `, swing ${row.span.toExponential(3)} s/h`}`;
        if (!row.values) continue;
        const m = row.values.length - 1;
        out.push(
          xy(
            label,
            row.values.map((_, i) => ((i / m) * run.seconds) / 3600),
            row.values.map((v) => (v - row.mean) * 1e9),
          ),
        );
      }
      const steady = run.rows.filter((row) => !row.values);
      for (const row of steady)
        out.push({
          kind: "hline",
          label: `${row.name}: steady ${row.mean.toExponential(4)} s/h (drawn at 0)`,
          y: 0,
        });
      return out;
    },
  },
  {
    id: "orb-kerr-scene",
    title: "Orbit & Frequency Experiments · relativistic test orbits",
    topics: ["black-hole-clocks", "ring-array"],
    source: { file: ORB_JS, lines: [124, 133] },
    calls:
      "b = orbitLab.radialBench(orbitLab.system([6, 7, 12][system]), spin, inclination); geodesic = [b.physical, b.compact, orbitLab.kerr(5, spin, inclination, sys.primaryMass)][kerr]; kerrPoints(geodesic, sys, cycle·u), u = his phase/1000 (a preview per 12 s with play); geodesic.{cycle, meanLoss, stable}; tracks: his trails(), kerrPoints(geodesic, sys, cycle·j/(m − 1)) for every body, m = 96·4·detail + 1",
    pages: [ORB],
    dims: 3,
    animate: true,
    params: [
      systemParam,
      { id: "spin", sym: "spin", label: "spin a", min: 0, max: 0.998, step: 0.001, value: 0.6 },
      { id: "inclination", label: "inclination (°)", min: 0, max: 45, step: 0.5, value: 12 },
      choice(
        "kerr",
        "kerr: his orbit radius menu",
        ["Modeled formation radius", "8 GM/c² · compact benchmark", "5 GM/c² · compact benchmark"],
        0,
      ),
      ...orbPhaseParams,
      RESOLUTION,
    ],
    axisRange: cubeRange("orb-kerr-scene"),
    axes: { x: { label: "x", unit: "km" }, y: { label: "y", unit: "km" }, z: { label: "z", unit: "km" } },
    note: "km is his metres ÷ 1000. His page loads paused at phase 0; play runs one polar cycle per 12 s, as his tick(). The three axes share one range, as his camera does.",
    series: (get, p, t) => {
      const arg = {
        n: pick(SYSTEMS, p.system),
        spin: p.spin,
        inclination: p.inclination,
        kerr: Math.round(p.kerr),
      };
      const still = memo(get, `pg-orb-kerr-${JSON.stringify(arg)}`, () =>
        inPage<{ ok: boolean; cycle: number; meanLoss: number; stable: boolean }>(
          get,
          ORB,
          `${KERR_PICK}if(!g)return {ok:false,cycle:0,meanLoss:0,stable:false,track:[]};
           return {ok:true,cycle:g.cycle,meanLoss:g.meanLoss,stable:g.stable};`,
          arg,
        ),
      );
      if (!still.ok) return [pts("No bound prograde solution at this radius", [[0, 0, 0]], 6)];
      const m = detailed(p, 385);
      const tracks = memo(get, `pg-orb-kerr-tracks-${JSON.stringify(arg)}-${m}`, () =>
        inPage<P3[][]>(
          get,
          ORB,
          `${KERR_PICK}const F=Array.from({length:a.m},(_,j)=>kerrPoints(g,sys,g.cycle*j/(a.m-1)));
           return F[0].slice(1).map((_,i)=>F.map(f=>f[i+1]));`,
          { ...arg, m },
        ),
      );
      const points = inPage<P3[]>(get, ORB, `${KERR_PICK}return kerrPoints(g,sys,g.cycle*a.u);`, {
        ...arg,
        u: orbPhase(p, t),
      });
      cube(
        "orb-kerr-scene",
        p,
        tracks.map((q) => scaled(q, 1e-3)),
      );
      return [
        pts(
          `${points.length - 1} test bodies · ${still.stable ? "radially stable" : "radially unstable"} · rider's mean lag ${(3600 * still.meanLoss).toExponential(4)} s/h`,
          scaled(points.slice(1), 1e-3),
          7,
          { sym: "Lam", color: arg.n === 12 ? "#b9e7fa" : "#c6f5de" },
        ),
        pts("Central mass", [[0, 0, 0]], 10, { color: "#ffdf9e" }),
        ...tracks.map((q, i) =>
          path(`Track of body ${i + 1} over one polar cycle`, scaled(q, 1e-3), { color: "#7ab3cd" }),
        ),
      ];
    },
  },
  {
    id: "orb-driven-scene",
    title: "Orbit & Frequency Experiments · driven dual axes",
    topics: ["time-ring", "rule-3"],
    source: { file: ORB_JS, lines: [143, 146] },
    calls: `${DRIVEN_CALL}; D = [d.settings.window, 2π / max(d.settings.a.z, d.settings.a.x)][timescale] (his frame()); orbitLab.drivenPoint(sys, d.settings, u·D, i).orbit.p, u = his phase/1000 (a preview per 12 s with play); trails: his trails(), drivenPoint(…, D·j/(m − 1), i).orbit.p, m = 96·4·detail + 1`,
    pages: [ORB],
    dims: 3,
    animate: true,
    params: [
      ...drivenParams,
      choice("timescale", "timescale: his Preview clock menu", ["Fast window", "Outer rotation"], 0),
      ...orbPhaseParams,
      RESOLUTION,
    ],
    axisRange: cubeRange("orb-driven-scene"),
    axes: { x: { label: "x", unit: "km" }, y: { label: "y", unit: "km" }, z: { label: "z", unit: "km" } },
    note: "km is his metres ÷ 1000. His page loads paused at phase 0; play runs the chosen preview clock (his fast trace window by default, or one outer rotation) once per 12 s, as his tick(). Frequency reference 'formation' and a 0.5 m dipole probe are his defaults.",
    series: (get, p, t) => {
      const run = orbDriven(get, p);
      const n = pick(SYSTEMS, p.system);
      const m = detailed(p, 385);
      const DUR = "const s=a.settings,outer=Math.max(s.a.z,s.a.x),D=a.orbit&&outer?L.TAU/outer:s.window;";
      const arg = { n, settings: run.settings, orbit: p.timescale >= 0.5 };
      const trails = memo(get, `pg-orb-driven-trails-${JSON.stringify(drivenArg(p))}-${arg.orbit}-${m}`, () =>
        inPage<P3[][]>(
          get,
          ORB,
          `${DUR}const sys=O.system(a.n);
           return Array.from({length:sys.count},(_,i)=>Array.from({length:a.m},(_,j)=>O.drivenPoint(sys,s,D*j/(a.m-1),i).orbit.p));`,
          { ...arg, m },
        ),
      );
      const points = inPage<P3[]>(
        get,
        ORB,
        `${DUR}const sys=O.system(a.n);return Array.from({length:sys.count},(_,i)=>O.drivenPoint(sys,s,a.u*D,i).orbit.p);`,
        { ...arg, u: orbPhase(p, t) },
      );
      cube(
        "orb-driven-scene",
        p,
        trails.map((q) => scaled(q, 1e-3)),
      );
      return [
        pts(
          `${points.length} driven bodies · peak rider speed ${sig(100 * run.maxBeta, 5)}% of c`,
          scaled(points, 1e-3),
          7,
          { color: n === 12 ? "#b9e7fa" : "#c6f5de" },
        ),
        pts("Central mass", [[0, 0, 0]], 10, { color: "#ffdf9e" }),
        ...trails.map((q, i) => path(`Path of body ${i + 1}`, scaled(q, 1e-3), { color: "#7ab3cd" })),
      ];
    },
  },
  {
    id: "orb-driven-trace",
    title: "Orbit & Frequency Experiments · driven dual axes: the rider's motion-induced lag",
    topics: ["time-ring", "rule-3"],
    source: { file: ORB_JS, lines: [30, 32] },
    calls: `${DRIVEN_CALL}; d.motion over d.settings.window, d.mean, d.span, d.f`,
    pages: [ORB],
    params: drivenParams,
    axes: {
      x: { label: "physical time", sym: "t", unit: "s" },
      y: { label: "rider lag per hour", sym: "Lam", unit: "s/h" },
    },
    series: (get, p) => {
      const d = orbDriven(get, p);
      const m = d.motion.length - 1;
      return [
        xy(
          `Rider's lag · peak to peak ${sig(d.span, 5)} s/h, dominant line ${sig(d.f, 5)} Hz`,
          d.motion.map((_, i) => (i / m) * d.window),
          d.motion,
          { sym: "Lam" },
        ),
        { kind: "hline", label: `Mean ${sig(d.mean, 6)} s/h`, y: d.mean },
      ];
    },
  },
  {
    id: "orb-driven-dipole",
    title: "Orbit & Frequency Experiments · driven dual axes: the dipole clock's magnetic contribution",
    topics: ["magnetic-sources", "rule-3"],
    source: { file: ORB_JS, lines: [30, 32] },
    calls: `${DRIVEN_CALL}; d.magnetic over one precession cycle, d.magneticSpan, d.magnetHz`,
    pages: [ORB],
    params: drivenParams,
    axes: {
      x: { label: "fraction of one precession cycle" },
      y: { label: "magnetic contribution to the lag", sym: "Lam", unit: "s/h" },
    },
    note: "When his model says the retarded field is required, the stored samples are still his but he does not draw them; the label says so.",
    series: (get, p) => {
      const d = orbDriven(get, p);
      const m = Math.max(1, d.magnetic.length - 1);
      return [
        xy(
          d.retarded
            ? "Retarded field required (he withholds this trace)"
            : `Dipole clock at 0.5 m · swing ${d.magneticSpan.toExponential(4)} s/h, drive ${sig(d.magnetHz, 5)} Hz`,
          d.magnetic.map((_, i) => i / m),
          d.magnetic,
          { sym: "Lam" },
        ),
      ];
    },
  },
  {
    id: "orb-formation-tests",
    title: "Formation tests",
    topics: ["time-ring", "ring-array"],
    source: { file: `${TFL_DIR}/orbit-samples.js`, lines: [1, 1] },
    calls: "integratedOrbits[key].{orbits, radial, contact, gap} for the ten saved runs",
    pages: [ORB],
    axes: {
      x: { label: "periods tested before contact or the end of the run" },
      y: { label: "largest radial excursion (%)", scale: "log" },
    },
    series: (get) => {
      const rows = memo(get, "pg-orb-tests", () =>
        inPage<{ key: string; orbits: number; radial: number; contact: boolean }[]>(
          get,
          ORB,
          "return a.map(key=>{const r=integratedOrbits[key];return {key,orbits:r.orbits,radial:r.radial,contact:r.contact};});",
          ORB_KEYS,
        ),
      );
      const layout: Record<string, string> = {
        flat: "one plane",
        tilted: "inclined, equal radii",
        wide: "inclined, staggered radii",
        nested: "12 tilted rings + planets (97 bodies)",
      };
      return rows.map((r) => {
        const [count = "", kind = ""] = r.key.split("-");
        return dots(
          `${count}${count === "12" ? " rings" : " planets"} · ${layout[kind]} · ${r.contact ? "contact" : "clear over run"} · ${sig(r.orbits)} periods · ${sig(100 * r.radial)}%`,
          [r.orbits],
          [100 * r.radial],
          r.contact ? 8 : 5,
        );
      });
    },
  },
];

export const defs: PlotDef[] = [...olDefs, ...i3dDefs, ...mlDefs, ...ofDefs, ...l8Defs, ...orbDefs];

// ---------------------------------------------------------------------------------------------------
// The demos of these pages, one Visual each
// ---------------------------------------------------------------------------------------------------
const live = (
  id: string,
  title: string,
  where: string,
  shows: string,
  sources: string[],
  plots: string[],
  reason?: string,
): Visual => {
  const note = NOTES[id] ?? (id.startsWith("tfl-") ? TFL_NOTE : undefined);
  return {
    id: `archive-${id}`,
    kind: "archive-viewer",
    title,
    where,
    shows,
    ...(note ? { live: note[0], differences: note[1] } : {}),
    sources,
    plots,
    status: "live",
    ...(reason ? { reason } : {}),
  };
};

const NO_CAMERA = cos(
  "His canvas is a projected 3D drawing with drag, zoom and focus controls; the plot uses the app's own 3D box, whose axes scale independently.",
);
const NO_CAMERA_EQUAL = cos(
  "His canvas is a projected 3D drawing with drag, zoom and focus controls; the plot uses the app's own 3D box, with one range on all three axes so his proportions hold.",
);
const TFL_NOTE: [string, Difference[]] = [
  "The root toolkit's live plots listed here, which call the same lab scripts this page loads.",
  [
    cos(
      "Not a separate copy of this page: it is redrawn by the toolkit group's plots, and their own differences (listed on the toolkit Visuals) apply.",
    ),
    miss(
      "This page's visible level menu and settings rail are replaced by the controls of those plots; settings they do not expose stay at his defaults.",
    ),
  ],
];
/** id → [what the live plots show, every difference from his original]. */
const NOTES: Record<string, [string, Difference[]]> = {
  "ol-level-1": [
    "3D points for the 6 mass spheres, 3 outer magnets and the central magnet of each chamber at his positions, with his centre-clock readout in the legend; level, pattern and motion controls, his time slider and his Play button (paused at t = 0 on load, as his page).",
    [
      NO_CAMERA,
      miss(
        "Solids are drawn as points, not as his shaded spheres and cylinders with spin stripes; trails, shell, axes, labels and wave rings (his six checkboxes, the overlay menu and the wave gain) are not drawn.",
      ),
      miss(
        "His 64 separate motion checkboxes are one choice: none ticked (his opening state) or all ticked.",
      ),
      miss("His speed slider is not offered: play uses his default speed 0.05."),
      miss(
        "The probe orbit marker and the metrics box are not in this plot (the orbit readouts are in ol-orbit-delay).",
      ),
      cos("Levels 1, 2 and 3 share one plot with his level menu."),
    ],
  ],
  "ol-level-4-lattice": [
    "A 2D curve of 3600·latticePotential against radius out to 1.5 outer radii in µs/h, his centre delay as a line, the three layer radii and the outer moving clock as points; sliders for pitch, radius, cavity, layer ratio and altitude with the limits his latticeSettings() applies.",
    [
      miss(
        "His page draws the lattice as a 3D array of sampled sites and prints readouts; the plot draws the radial clock-lag profile instead, which his page does not chart.",
      ),
      miss(
        "The module menu (chamber or network), unit mass, speed mode and prescribed speed are not offered (chamber, 5,050,000 kg, circular: his defaults).",
      ),
      miss(
        "Readouts for peak compactness, critical mass, local compactness, boundary and surface compactness and orbital period are not shown.",
      ),
      cos(
        "The linked layered-lattice-cutaway plot draws his inspectionData sites, not this page's latticeGeometry subsample.",
      ),
    ],
  ],
  "ol-level-4-outer-gap": [
    "A 3D scene of the three chamber centres, their solids, the gap clock and the first 2 s of the clock and satellite paths, starting on his page-load preview pose and playing his reference motion with his Play study path button; plus a 2D trace of the gap clock's gravity delay in s/h over his 10 s window with its mean; his configuration menu.",
    [
      NO_CAMERA,
      miss("Solids are points, not shaded bodies; chamber envelopes are not drawn."),
      miss(
        "The gap motion checkboxes (binary, satellite, formation Z/X) are not offered; the preview is their opening state (all unticked).",
      ),
      miss(
        "The 2D gravity trace is not on his page (he prints its mean in a table); the table's motion, clearance and gap columns appear only in legends.",
      ),
    ],
  ],
  "ol-level-4-shell": [
    "A 2D log–log curve of shellAt(radius, mass).loss and .pressureRatio against shell mass, a point for his chosen shell mass and a line at the target loss; sliders for radius, shell mass and target with his input limits.",
    [
      miss("His page prints readouts for one shell; the curve across masses is not on his page."),
      miss(
        "The icosahedral planetary array drawing and its readouts (array mass, module mass, array delay, packing) are not drawn.",
      ),
      miss(
        "Readouts for Schwarzschild radius, compactness, status, target mass and target networks are not shown; the 'Use Earth mass' and 'Apply target' buttons are not offered.",
      ),
    ],
  ],
  "ol-level-5": [
    "A 2D view of his orbit plane (x–z) with the two or three lattices, the free-falling outer clock and its path, period, centre delay and probe lag in the legend; controls for shape, separation and the masses of B and C, and his Play mutual orbit button (still at load, as his page).",
    [
      miss(
        "Drawn flat in his orbit plane instead of his 3D canvas; lattices are points, not layered spheres, and the potential and wave overlays are not drawn.",
      ),
      miss(
        "The module menu, 'Load light triple', the lattice settings link and the near-zero panel's inputs are not offered.",
      ),
      miss(
        "Per-body rows (speed, cavity clock loss), clearance, tide and wave-lifetime readouts are not shown.",
      ),
      miss("His time and speed sliders are not offered: play uses his default speed 0.05 from t = 0."),
    ],
  ],
  "ol-level-6": [
    "A 2D log plot of the three Level 6 probe-clock lags in µs/h read from his readouts (as he prints them), and the lab-model ring picture with the same three clocks.",
    [
      miss(
        "His animated ring canvas (planets, central mass, orbit timeline, inertial or rotating frame, focus menu, overlays) is not redrawn from this page: its geometry is private to his script.",
      ),
      miss(
        "The six orbit facts (period, spacing, mass ratio, compactness) are not plotted; they are read and checked in the test.",
      ),
      cos("Levels 6 and 7 share one probe plot."),
      cos(
        "The ring picture (time-ring-clock-spots) uses fieldLab with his planet mass swapped in, a different code path that gives the same printed numbers.",
      ),
    ],
  ],
  "ol-level-7": [
    "A 2D log plot of the four Level 7 probe-clock lags in µs/h read from his readouts (as he prints them), and the lab-model formation pictures.",
    [
      miss(
        "His animated twelve-ring canvas (timeline, reference frame, focus drill-down, overlays) is not redrawn from this page: its geometry is private to his script.",
      ),
      miss("The six orbit facts are not plotted; they are read and checked in the test."),
      cos("Levels 6 and 7 share one probe plot."),
      cos(
        "The formation pictures (level-7-*) use fieldLab with his planet mass swapped in, a different code path that gives the same printed numbers.",
      ),
    ],
  ],
  "ol-orbit-calculator": [
    "A 2D log plot of his combined, gravity and motion delay per hour over his 0–20 s time range, with his formatted readouts and the speed in the legend; controls for level, orbit frequency, chamber mass and his two probe-motion checkboxes, with his input limits.",
    [
      miss(
        "His calculator prints live numbers at one instant; the plot draws them against his time slider's range, which his page does not chart.",
      ),
      miss(
        "'Restore original orbit' and 'Match 2.420 ns/h speed' buttons and the two probe-plane rotation checkboxes are not offered.",
      ),
      miss(
        "Readouts for radius, mean motion, proper time, difference from the centre and clearance are not shown.",
      ),
      cos(
        "A term that is 0 everywhere (motion with no probe motion ticked, or every term at chamber mass 0) has no line on the log axis.",
      ),
    ],
  ],
  "ol-clock-comparison": [
    "A 2D line of how far the probe clock is behind against the distant clock's seconds over one hour, with his duration() readouts per hour and per year in the legend; his level menu.",
    [
      miss("His two clock faces and lag dial are not drawn; the lag is one line."),
      cos(
        "The line is lagPerHour/3600 × distant time, which is his widget's own branch for a constant rate (clock-compare.js:129).",
      ),
      miss("For levels 6 and 7 only the exterior stationary clock is used; his probe menu is not offered."),
      miss("The readouts '1 − rate', elapsed distant time and the probe note are not shown."),
    ],
  ],
  "ol-near-zero-clock-limit": [
    "A 2D log plot of schwarzschildClockTarget(rate).orbitRadius and .hoverGap against clock rate, with points at the chosen rate and at his limiting 0.707107 s/s; a rate slider with his range and default.",
    [
      miss("His panel prints three readouts for one rate; the curves across all rates are not on his page."),
      miss("Specific energy is not shown, and his status sentence is not shown."),
    ],
  ],
  "ol-nested-inspection": [
    "Three 3D plots from latticeInspection.scene(path): one ring, one lattice's sampled sites and one chamber's ten bodies.",
    [
      NO_CAMERA,
      miss(
        "His click-through drill-down with a trail and focus menu is three fixed plots at paths ['0'], ['0','0'] and one chamber; other rings, lattices, chambers and the single-body level are not offered.",
      ),
      miss(
        "Bodies are points and guide lines, not his shaded solids; his title and info text are in legends only.",
      ),
    ],
  ],
  "i3d-natural-orbit": [
    "A 3D scene of the 12 assemblies at 1 AU with their links, his enlarged seven-lattice ring around each site and the central primary, in his colours, at his frame (paused on frame 0 at load; his Play button runs the orbit in 10.5 s and stops), with his near-outside and 2 AU probe markers and their lags in µs/h, and a 2D plot of both lags over the orbit; his view menu and time slider.",
    [
      NO_CAMERA,
      cos("Ring centres and lattices are points of one size, not his shaded spheres."),
      miss("The 2D lag plot is not on his page (he prints the two numbers for the current frame)."),
      miss(
        "Readouts for compactness, Schwarzschild radius, body compactness and the four findings are not shown; zoom, reset view and component picker are not offered.",
      ),
    ],
  ],
  "i3d-held-stasis": [
    "A 3D scene of the 12 held rings at 1 AU with their links, his enlarged seven-lattice ring around each site, in his colours, his centre, near-outside and 2 AU probe markers, the holding force and the three lags in the legend; and the lattice with the pull on each ring.",
    [
      NO_CAMERA,
      cos(
        "Ring centres and lattices are points of one size, not his shaded spheres; the three lags are on the centre marker's legend entry.",
      ),
      miss("Compactness, Schwarzschild radius and magnetic support ratio readouts are not shown."),
      cos("The linked lattice-pull-held-still plot adds force arrows his page does not draw."),
    ],
  ],
  "i3d-release-from-rest": [
    "The explainer group's 3D contraction scene and the 2D plot of the centre, near and far lags against years, both from latticeTest.frames.",
    [
      NO_CAMERA,
      cos("Redrawn by the explainer group's two plots; their differences are listed on lattice-release.gif."),
      miss(
        "The 2D lag plot is not on his page (he prints the current frame's numbers); the fixed or follow zoom menu is not offered.",
      ),
    ],
  ],
  "i3d-inspection": [
    "Three 3D plots from latticeInspection.scene(path): one ring, one lattice's sampled sites and one chamber's ten bodies.",
    [
      NO_CAMERA,
      miss("His component picker with a trail is three fixed plots; other components are not offered."),
      miss("The title and facts panel are in legends only."),
    ],
  ],
  "ml-ring-cases": [
    "A 2D view in ring radii of the 7 lattices, the central mass, the nominal positions and the gap clock for one case at his getPose() of his time (paused at orbit 0 on load; his Play button advances 0.75 orbits per second to the longest run's end), with spacing error, closest gap, lag rate and orbit in the legend; case, nudge, time and play controls.",
    [
      cos("His page shows the three cases side by side; the plot shows one at a time with a case control."),
      miss("The inertial view is not offered (rotating view only)."),
      miss(
        "The accumulated lag (elapsedLagUs), the header facts (radius, mass ratio, period, spacing), the status line and the three findings are not shown.",
      ),
      miss("Bodies are points, not sized disks; contact is not marked."),
    ],
  ],
  "ml-spacing-drift-chart": [
    "A 2D log plot of spacing error (%) against reference orbits for the three cases, with each run's end in the legend, on his axis bounds; one plot per nudge (his nudge menu).",
    [
      miss("His moving cursor at the current time is not drawn."),
      cos("Case names are his labels, with the end orbit added."),
      cos("His nudge menu is two plots, one per nudge, because his axis bounds change with it."),
    ],
  ],
  "of-ring": [
    "A 97 × 97 heatmap of lagAt at his raster's cell centres over ±3.25 ring radii, on his linear colour scale up to his cap (read from his drawMap), with the 7 lattices, the central mass, his 1 R circle, his dashed axes and the probe clock, paused at orbit 0 on load and played at his 0.8 orbits per second by his Play button; and a 2D log plot of total and lattice-only lag along the probe line on his decade bounds, with the chosen probe clock's readouts as he prints them; sources, probe, time and play controls.",
    [
      cos(
        "His map marks (the bodies, the 1 R circle, the dashed axes and the probe clock) are points and lines in the plot's own style.",
      ),
      miss("His profile's vertical line at the probe is not drawn; the probe is marked by its two points."),
      miss("The min–max band over the run and the three findings are not shown."),
      cos(
        "The two linked explainer plots redraw the same scene by another code path; their differences are listed on exterior-clocks.gif.",
      ),
    ],
  ],
  "of-array": [
    "A 97 × 97 heatmap of lagAt at his raster's cell centres over ±3.25 AU on his linear colour scale up to his cap, with his 12 ring centres (in and off the slice), his dashed axes and the probe clock, and a 2D log plot of total and lattice-only lag along the probe line on his decade bounds, with the chosen probe's readouts as he prints them; sources and probe controls.",
    [
      cos("Ring centres off the z = 0 slice are a second legend entry instead of his hollow markers."),
      miss("The findings text and his profile's vertical line at the probe are not shown."),
      cos("Profile samples that land on a body (infinite lag) are left out."),
    ],
  ],
  "l8-readings": [
    "A 2D log plot of the four clocks of a chosen level (his opening scope is Level 1) in s/h, and a second plot of nine clocks of the black-hole comparison as fractional loss; his level menu on the first, mass, spin and inclination on the second.",
    [
      miss("His table and three featured cards are drawn as points on a log axis."),
      miss(
        "The black-hole plot leaves out his rows 'Clock embedded in a planet', 'Driven rider', 'Level 8 far clock' and the two Earth rows.",
      ),
      miss(
        "The level plot leaves out the rows he adds from level 4 up (clock carried inside a planet, alternate core centre).",
      ),
      miss(
        "Layout, original-chamber, dipole, reference, duration, limit, margin, hover, near, far and speed controls are not offered (his defaults); the hollow-cluster scope is in l8-hollow-cluster.",
      ),
      miss(
        "Values are against infinity; his 'elapsed per reference second' and lag-over-duration columns are not shown.",
      ),
    ],
  ],
  "l8-ledger": [
    "A 2D log plot of the running total and each row's increment in s/h for his ledger rows (rows 1–7 in his opening scope, every row in the black-hole scope); clock-position and scope controls.",
    [
      miss(
        "His table is drawn as a line and points; row names and notes are not shown except row 1; the selected row is not highlighted.",
      ),
      miss("In the hollow-cluster scope his extra '8 · Hollow cluster' row is not drawn."),
      miss("The galaxy checkbox is fixed on (his default) and the Earth comparison sentences are not shown."),
      cos("Drawn on click (levelEight.embedded takes about a second)."),
    ],
  ],
  "l8-tuning": [
    "A 2D log plot of the lag in s/h at levels 1–7 (1–8 in the black-hole scope) for his three layouts; clock-role and scope controls.",
    [
      miss(
        "His table shows the chosen and the best layout per level with a change column and notes; the plot shows all three layouts as points.",
      ),
      miss("His hollow-cluster row is not drawn."),
      miss(
        "Per-level arrangement menus and 'inspect' buttons are not offered; a failed finite spacing check is not marked.",
      ),
      cos("Drawn on click (about 1.5 s)."),
    ],
  ],
  "l8-alternates": [
    "A 2D log plot in µs/h of the baseline and alternate planet clock, central surface and core centre for levels 6 and 7; his tide and Level 7 core menus.",
    [
      miss("His table is drawn as points; orbit radius, tide and drift columns are not shown."),
      miss("'Read alternate' buttons are not offered."),
      cos("Drawn on click (about a second)."),
    ],
  ],
  "l8-hollow-cluster": [
    "A 2D curve of the held-clock lag (ms/h) against distance from the centre on a log axis, with the centre readout as a line and the outer-edge and 10 × radius readouts as points; outer radius and inner edge with his input limits, and his orbital-unit menu.",
    [
      miss(
        "His canvas of ten representative circular tracks is not drawn; the radial lag curve is not on his page (he lists the three readouts).",
      ),
      miss(
        "Total mass is fixed at his default 10¹² solar masses; the diffuse, sparse and extreme presets are not offered.",
      ),
      miss(
        "Compactness, circular speed, spacing, module diameter, encounter estimate and the finding sentence are not shown.",
      ),
    ],
  ],
  "l8-scene-3d": [
    "A 3D scene in light-days of the 12 formation centres moving along their 12 tracks around the black hole, with the nearby held clock, in his track, formation and clock colours, at his phase (paused at 0 on load; his Play button runs a cycle per 10 s); spin, inclination, phase, play and resolution controls.",
    [
      NO_CAMERA_EQUAL,
      miss("The inside view of one formation (focus menu, transported axes) is not offered."),
      miss("Mass, limit, margin, hover, near, far and speed inputs are fixed at his defaults."),
      cos("Positions are in light-days (his metres ÷ fieldLab.LIGHT_DAY); his canvas has no axis units."),
      cos("The black hole is a point in his label colour, not a dark disc of his horizon radius."),
    ],
  ],
  "l8-tide-check": [
    "A 2D log plot of the refined and coarse largest neighbour drift (%) against tide limit for his six stored runs, marked kept or lost, and a second plot of the stored clock lag in s/h.",
    [
      cos("His sweep table and status line are drawn as two plots."),
      miss("'Run selected tide check' and the sweep buttons are not offered."),
      miss(
        "The system readout list (orbital radius, cycle, Hill radius and so on) is not shown; stored radii are in a legend.",
      ),
    ],
  ],
  "l8-passing-well-trace": [
    "A 2D line of his 513 trace values in µs/h against time (hours for the closest passage, years for one polar cycle, as his caption), with peak, swing and his note in the legend; his trace-window menu.",
    [
      cos(
        "The y axis is absolute µs/h; his canvas scales the trace between its own minimum and maximum with no axis numbers.",
      ),
      miss("The Level 8 inputs are his defaults; they are not offered here."),
    ],
  ],
  "orb-gravity": [
    "A 3D scene in km of the bodies and central mass at his phase (paused at 0 on load; his Play button runs the saved preview once per 12 s), with every body's path over the preview and his surface and nearby clocks in his colours, and a 2D plot of each probe clock's variation around its mean in ns/h; formation, layout, phase, play and resolution controls.",
    [
      NO_CAMERA_EQUAL,
      cos("His far clock is off his canvas at 1 light-day and is not drawn in either."),
      miss(
        "The far-clock distance input is fixed at his default 1 light-day; focus and fit controls are not offered.",
      ),
      cos(
        "His trace gives each clock its own vertical scale; the plot uses one ns/h axis, so the smaller swing looks flat.",
      ),
      miss(
        "The readings list (closest gap, radial excursion, one-plane control, tide bound) is not shown; the distant clock's steady value is a line at 0.",
      ),
    ],
  ],
  "orb-kerr": [
    "A 3D scene in km of the test bodies on his Kerr orbit at his phase (paused at 0 on load; his Play button runs a polar cycle per 12 s), with every body's track over one polar cycle in his colours, stability and the rider's mean lag in the legend; formation, spin, inclination, orbit radius, phase, play and resolution controls.",
    [
      NO_CAMERA_EQUAL,
      cos("The central body is a fixed-size marker, not a sphere of his model radius."),
      miss("His trace panel (a flat line at the mean lag) is given as a legend number."),
      miss(
        "Polar cycle, nodal precession, radial stability coefficient and the nested-track rows are not shown.",
      ),
    ],
  ],
  "orb-driven": [
    "A 3D scene in km of the driven bodies and every body's path at his phase of his preview clock (fast trace window or one outer rotation; paused at 0 on load; his Play button runs it once per 12 s), a 2D trace of the rider's lag in s/h with its mean, and a 2D trace of the dipole clock's magnetic contribution; formation, the two speed bounds, axis ratio, drive ratio, preview clock, phase, play and resolution controls.",
    [
      NO_CAMERA_EQUAL,
      miss(
        "Inner planet orbits, surface rotation and the focused rider are not drawn (his focus menu is not offered).",
      ),
      miss(
        "Frequency reference, dipole probe distance, swap and invert controls are not offered (his defaults).",
      ),
      cos(
        "The two traces are separate plots with absolute axes; his are stacked, each on its own scale around its mean.",
      ),
      miss(
        "The axis and frequency sweep table is not plotted; the speed-bound and frequency readouts are only partly in legends.",
      ),
    ],
  ],
  "orb-formation-tests": [
    "A 2D log scatter of the ten saved runs: periods tested against largest radial excursion (%), one legend entry per run with contact or clear.",
    [
      cos("His table is drawn as a scatter; the closest-gap and refinement columns are not shown."),
      miss("The current row is not highlighted."),
    ],
  ],
};
for (const k of ["ol-level-2", "ol-level-3"]) NOTES[k] = NOTES["ol-level-1"] as [string, Difference[]];

const TFL_LEVELS = [
  "Single chamber",
  "Eight-chamber cube",
  "Diamond network of cubes",
  "Planet lattice",
  "Orbiting binary",
  "Seven-planet ring",
  "Twelve-ring formation",
  "Galactic formation",
  "Einstein cluster of cubes",
  "Held well + ring stack",
  "Held well + stability shell",
];
/**
 * The Temporal Field Lab page is the root toolkit's engine, so its demos are redrawn by the toolkit
 * groups' plots: the plots of every toolkit Visual whose id starts with one of the prefixes.
 */
const toolkitPlots = (...prefixes: string[]) => {
  // only plots that exist in the visual groups right now (a toolkit Visual may name an older id)
  const drawn = new Set([g1, g2, g3, g4, tka, tkb].flatMap((g) => g.defs.map((d) => d.id)));
  return [
    ...new Set(
      [...tka.visuals, ...tkb.visuals]
        .filter((v) => prefixes.some((q) => v.id.startsWith(q)))
        .flatMap((v) => v.plots)
        .filter((id) => drawn.has(id)),
    ),
  ];
};
const TFL_SAME =
  "The page runs the same scripts as the root toolkit (temporal-field-lab/*.js are byte-identical to lab/*.js), so the toolkit's live plots redraw it.";

export const visuals: Visual[] = [
  // --- orbital-levels/time_machine.html ---
  ...(["one full chamber", "8-chamber cube", "full 3-level network"] as const).map((name, i) =>
    live(
      `ol-level-${i + 1}`,
      `${i + 1} — ${name}`,
      `${OL}:110`,
      `${[1, 8, 48][i]} chamber${i ? "s" : ""} with their ten moving solids each, and the live clock delay at the centre.`,
      [
        `${OL}:1032 chamberInstances(level, phases)`,
        `${OL}:720 chamberState(ch, index, pattern, phases)`,
        `${OL}:1057 worldSolids`,
        `${OL}:688 liveCalc → central`,
      ],
      ["ol-chamber-network", "ol-orbit-delay"],
    ),
  ),
  live(
    "ol-level-4-lattice",
    "Layered chamber lattice",
    `${OL}:306`,
    "A two-layer lattice of chambers the size of a planet: site count, mass, the clock lag at the centre and on an outer moving clock.",
    [`${OL}:505 latticeState(settings)`, `${OL}:951 latticePotential(lattice, radius)`],
    ["ol-lattice-potential", "layered-lattice-cutaway"],
    "His sampled lattice sites (latticeGeometry) are a display subsample and are not drawn; the cutaway plot uses his inspectionData sites.",
  ),
  live(
    "ol-level-4-outer-gap",
    "Prograde circumbinary gap",
    `${OL}:349`,
    "Two large chambers, a small satellite and a clock held in the gap, in three configurations with their gravity and motion delays.",
    [
      `${OL}:768 gapConfigurations`,
      `${OL}:1061 gapSnapshot(config, time)`,
      `${OL}:1099 summarizeGap`,
      `${OL}:1115 gapComparison()`,
    ],
    ["ol-outer-gap-scene", "ol-outer-gap-gravity"],
  ),
  live(
    "ol-level-4-shell",
    "Planetary array and ideal hollow shell",
    `${OL}:375`,
    "The clock loss at the centre of an ideal hollow shell of a chosen radius and mass, with the mass needed for a target loss.",
    [`${OL}:465 shellAt(radius, mass)`, `${OL}:476 planetaryState()`],
    ["ol-hollow-shell-loss"],
    "The twelve-network icosahedral array picture (arrayVertices) is not drawn; its one number, arrayDelay, is not plotted either.",
  ),
  live(
    "ol-level-5",
    "Level 5 · Mutual gravitational orbits",
    `${OL}:251`,
    "Two or three lattices in a mutual circular orbit, with a free-falling outer clock integrated around them.",
    [
      `${OL}:544 gravityOrbitState(lattice, settings)`,
      `${OL}:1431 gravityOrbitPositions`,
      `${OL}:1469 gravityProbeState(state, phase)`,
    ],
    ["ol-mutual-orbit"],
  ),
  live(
    "ol-level-6",
    "Level 6 · Seven-planet ring",
    `${OL}:110`,
    "Seven planets around a central mass, with three probe clocks (exterior, on Planet 1, on the central mass).",
    [
      `${OL_DIR}/orbital-levels.js:47 ring()`,
      `${OL_DIR}/orbital-levels.js:162 clockModel()`,
      `${OL_DIR}/orbital-levels.js:209 reportClock → clockCompare.update`,
    ],
    ["ol-ring-probe-clocks", "time-ring-clock-spots"],
    "The model is private to his script, so the probe lags are read from his own readouts. The ring picture comes from the lab model (time-ring-clock-spots), which gives the same 14.4, 24.0 and 68.3 µs/h.",
  ),
  live(
    "ol-level-7",
    "Level 7 · Twelve-ring formation",
    `${OL}:110`,
    "Twelve rings around one central mass, with four probe clocks.",
    [
      `${OL_DIR}/orbital-levels.js:435 ring(12, …)`,
      `${OL_DIR}/orbital-levels.js:178 clockChoices()`,
      `${OL_DIR}/orbital-levels.js:209 reportClock`,
    ],
    ["ol-ring-probe-clocks", "level-7-formation", "level-7-ring-one", "level-7-clocks"],
    "The model is private to his script, so the probe lags are read from his own readouts. The formation pictures come from the lab model with his planet mass swapped in (level-7-*), which gives the same 3.01 years, 19.91 µs/h and 12.04 ms/h.",
  ),
  live(
    "ol-orbit-calculator",
    "Orbiting critical temporal distortion point",
    `${OL}:418`,
    "A test clock orbiting through the chamber field: gravity, motion and combined delay per hour.",
    [`${OL}:670 orbitState`, `${OL}:688 liveCalc`, `${OL}:685 potentialAt`, `${OL}:686 srDeficit`],
    ["ol-orbit-delay"],
  ),
  live(
    "ol-clock-comparison",
    "Clock comparison",
    `${OL}:128`,
    "A distant observer's clock beside the level's probe clock, and how far the probe has fallen behind.",
    [
      `${OL_DIR}/clock-compare.js:124 clockCompare.update({lagPerHour, distant})`,
      `${OL_DIR}/clock-compare.js:12 duration()`,
    ],
    ["ol-clock-comparison"],
    "The clock faces and the lag dial are a drawing of the same lag and are not redrawn.",
  ),
  live(
    "ol-near-zero-clock-limit",
    "Near-zero clock-rate limit",
    `${OL}:287`,
    "Where a circular orbit or a hovering clock would have to sit, in Schwarzschild radii, for a chosen clock rate.",
    [`${OL}:585 schwarzschildClockTarget(rate)`],
    ["ol-near-zero-clock"],
  ),
  live(
    "ol-nested-inspection",
    "Nested drill-down: Ring → Lattice → Chamber → body",
    `${OL}:125`,
    "Opening one ring, one lattice, one chamber and one body of the formation, each from his frozen geometry.",
    [
      `${I3D_DIR}/inspection.js:33 latticeInspection.scene(path)`,
      `${I3D_DIR}/inspection-data.js:1 inspectionData`,
    ],
    ["nested-zoom-ring", "nested-zoom-planet", "nested-zoom-chamber"],
  ),
  // --- interplanetary-3d/index.html ---
  live(
    "i3d-natural-orbit",
    "Natural orbit",
    `${I3D}:83`,
    "Twelve assemblies orbiting a central primary, with the lag of a near-outside and a far probe over one orbit.",
    [`${I3D_DIR}/lattice-data.js:1 latticeTest.natural`, `${I3D_DIR}/viewer.js:106 drawFormation`],
    ["i3d-natural-orbit-scene", "i3d-natural-orbit-lags"],
  ),
  live(
    "i3d-held-stasis",
    "Held stasis",
    `${I3D}:84`,
    "The twelve rings held still on a cuboctahedron 1 AU apart, with the centre, near and far clock lags.",
    [`${I3D_DIR}/lattice-data.js:1 latticeTest.sites, .edges, .frames[0], .holdingForceN`],
    ["i3d-held-stasis-scene", "lattice-pull-held-still"],
  ),
  live(
    "i3d-release-from-rest",
    "Release from rest",
    `${I3D}:85`,
    "The same lattice let go: it contracts to the test cutoff in 3.71 years while the three clock lags rise.",
    [`${I3D_DIR}/lattice-data.js:1 latticeTest.frames[193]`],
    ["lattice-release-scene", "lattice-release"],
  ),
  live(
    "i3d-inspection",
    "Open a component",
    `${I3D}:109`,
    "The same nested drill-down as on the orbital-levels page.",
    [`${I3D_DIR}/inspection.js:33 latticeInspection.scene(path)`],
    ["nested-zoom-ring", "nested-zoom-planet", "nested-zoom-chamber"],
  ),
  // --- magnetic-lattice/index.html ---
  live(
    "ml-ring-cases",
    "Magnetic lattice test: gravity alone, Jupiter-scale dipoles, idealized feedback",
    `${ML}:147`,
    "The seven-lattice ring after a 300 km or 30 km nudge in three cases, with spacing error, closest gap and the gap clock's lag.",
    [
      `${RING_DATA}:1 ringExperiment.cases, .smallerCases (frames of simulate.py)`,
      `${ML_DIR}/animation.js:117 getPose`,
    ],
    ["ml-ring-case", "ring-nudge-gravity-alone", "ring-nudge-magnetic-feedback"],
  ),
  live(
    "ml-spacing-drift-chart",
    "How far the spacing drifts",
    `${ML}:123`,
    "Spacing error against reference orbits for the three cases, on a log axis.",
    [
      `${RING_DATA}:1 ringExperiment.cases[k].frames[].{orbit, errorPct}`,
      `${ML_DIR}/animation.js:192 drawChart`,
    ],
    ["ml-spacing-drift", "ml-spacing-drift-30km", "ring-nudge-spacing-error"],
  ),
  // --- magnetic-lattice/outside-field.html ---
  live(
    "of-ring",
    "One orbiting ring",
    `${OF}:64`,
    "A map of the lag of clocks held outside the orbiting ring, and the rates along a line through the probe clock.",
    [`${ML_DIR}/outside-field.js:51 lagAt(x, y, sources, length)`, `${ML_DIR}/outside-field.js:20 ringViews`],
    ["of-ring-map", "of-ring-profile", "held-clock-outside-ring", "held-clock-wobble"],
  ),
  live(
    "of-array",
    "Interplanetary lattice",
    `${OF}:65`,
    "The same map and probe line for the twelve-ring interplanetary lattice held at 1 AU.",
    [`${ML_DIR}/outside-field.js:51 lagAt`, `${ML_DIR}/outside-field.js:37 arrayBodies`],
    ["of-array-map", "of-array-profile"],
  ),
  // --- temporal-field-lab/index.html ---
  ...TFL_LEVELS.map((name, i) =>
    live(
      `tfl-level-${i + 1}`,
      `${i + 1} · ${name}`,
      `${TFL}:35`,
      `Level ${i + 1} of the full lab: the 3D temporal field canvas (warped lattice, clock-rate well, contour slices or field lines), the three probe clock readings and the level's settings rail.`,
      [
        "lab/viewer.js:122 configuration",
        "lab/viewer.js:2247 renderMap",
        "lab/model.js fieldLab.configuration / snapshot / gravity / magnetic",
      ],
      toolkitPlots(`toolkit-tk-level-${String(i + 1).padStart(2, "0")}-`),
      TFL_SAME,
    ),
  ),
  live(
    "tfl-level-12",
    "12 · Chamber icosahedron and beam",
    `${TFL}:35`,
    "The chamber icosahedron and its beam and pulse.",
    [
      "lab/viewer.js:1036 renderBeamMap",
      "lab/chamber-beam.js chamberBeam.frame",
      "lab/emitted-pulse.js emittedPulse.model",
    ],
    toolkitPlots("toolkit-l12-"),
    TFL_SAME,
  ),
  live(
    "tfl-level-13",
    "13 · Temporal crystal",
    `${TFL}:35`,
    "The temporal crystal's wave map and core build-up by frequency.",
    ["lab/viewer.js:1268 crystalSolve", "lab/temporal-crystal.js temporalCrystal.build / solve"],
    toolkitPlots("toolkit-l13-"),
    TFL_SAME,
  ),
  live(
    "tfl-level-14",
    "14 · Time stasis chamber",
    `${TFL}:35`,
    "The beam-fed crystal, the concentric shells and the focused-wave model.",
    [
      "lab/viewer.js:1814 renderStasisMap",
      "lab/stasis-wave.js createStasisWave",
      "lab/stasis-shells.js",
      "lab/stasis-focus.js",
    ],
    toolkitPlots("toolkit-l14-"),
    TFL_SAME,
  ),
  live(
    "tfl-level-15",
    "15 · Temporal-charge Time Chamber",
    `${TFL}:35`,
    "The temporal-charge chamber parts up to the calm Time Stasis Chamber.",
    ["lab/viewer.js:2067 renderCalmChamber", "lab/calm-chamber.js calmChamber", "lab/calm-chamber-data.js"],
    toolkitPlots("toolkit-l15-", "toolkit-calm-"),
    TFL_SAME,
  ),
  live(
    "tfl-wave-trace",
    "Temporal wave trace",
    `${TFL}:293`,
    "The lag of the core, near and far probe over one cycle, or across the speed range.",
    ["lab/viewer.js:2347 renderWave", "lab/viewer.js:197 sampled"],
    toolkitPlots("toolkit-tk-wave-trace"),
    TFL_SAME,
  ),
  live(
    "tfl-clock-race",
    "Ticking clocks at each level’s highest time dilation",
    `${TFL}:309`,
    "Each level's slowest clock ticking against the distant one.",
    ["lab/viewer.js:2470 renderTicking", "lab/lab-readings.js labReadings.peak"],
    toolkitPlots("toolkit-tk-ticking-clocks"),
    TFL_SAME,
  ),
  live(
    "tfl-compare-levels",
    "Compare all eleven levels",
    `${TFL}:318`,
    "Core, near and far clock lag for every level side by side.",
    ["lab/viewer.js:351 updateComparison"],
    toolkitPlots("toolkit-tk-compare-all-levels"),
    TFL_SAME,
  ),
  live(
    "tfl-ledger",
    "One clock, from the chamber up",
    `${TFL}:326`,
    "One planet clock's lag added up level by level.",
    ["lab/viewer.js:402 updatePanels", "lab/lab-readings.js labReadings.ledger"],
    toolkitPlots("toolkit-tk-one-clock-ledger"),
    TFL_SAME,
  ),
  live(
    "tfl-tuner",
    "Tune clock rates at every level",
    `${TFL}:332`,
    "Baseline, closer and wider layouts at each level and what they do to the clock.",
    ["lab/viewer.js:429 updatePanels", "lab/lab-readings.js labReadings.tuner"],
    toolkitPlots("toolkit-tk-tuner"),
    TFL_SAME,
  ),
  live(
    "tfl-findings",
    "What changes the planet clock?",
    `${TFL}:337`,
    "The alternate Level 6 and 7 layouts against the baseline.",
    ["lab/viewer.js:290 updateDesignControls", "lab/clock-designs.js clockDesigns.alternatives"],
    toolkitPlots("toolkit-tk-planet-clock-findings"),
    TFL_SAME,
  ),
  live(
    "tfl-rate-experiments",
    "Clock-rate experiments",
    `${TFL}:347`,
    "The chamber-beam frequency sweep.",
    ["lab/clock-rate-experiments.js:287", "lab/clock-rate-sweep-data.js clockRateSweepData.readings"],
    toolkitPlots("toolkit-tk-beam-frequency-sweep"),
    TFL_SAME,
  ),
  live(
    "tfl-slow-clock-designs",
    "Clock / Elapsed s/s / Model requirements",
    `${TFL}:355`,
    "Designs that reach one second per hundred reference seconds.",
    ["lab/clock-rate-experiments.js:360", "lab/clock-designs.js clockDesigns.heldStack"],
    toolkitPlots("toolkit-tk-slow-clock-designs"),
    TFL_SAME,
  ),
  live(
    "tfl-research-v2",
    "Temporal waves v2: what makes them, and what they do to clocks",
    `${TFL}:364`,
    "Four button-run studies: the network flip, a planet of cubes, a breathing planet and orbits.",
    ["lab/viewer.js:2831 runResearch", "lab/temporal-research.js temporalResearch"],
    toolkitPlots("toolkit-tk-research-"),
    TFL_SAME,
  ),
  // --- temporal-field-lab/level-8.html ---
  live(
    "l8-readings",
    "Readings for Level N",
    `${L8}:49`,
    "The clock table for a chosen level, or the black-hole comparison with held, free and reference clocks.",
    [
      `${L8_JS}:119 blackHoleClocks → levelEight.readings`,
      `${L8_JS}:144 inspectedClocks → levelEight.inspection`,
    ],
    ["l8-black-hole-readings", "l8-level-readings"],
    "The hollow-cluster scope of the same table is covered by l8-hollow-cluster; his Earth reference rows are not plotted.",
  ),
  live(
    "l8-ledger",
    "One clock, from the chamber up",
    `${L8}:59`,
    "One planet clock followed from its chamber into the black-hole orbit, row by row.",
    [`${L8_JS}:207 updateLedger`, "lab/level8-model.js levelEight.embedded(data, placement, beta, galactic)"],
    ["l8-ledger"],
  ),
  live(
    "l8-tuning",
    "Tune clock rates at every level",
    `${L8}:69`,
    "The lag of a held, nearby, free or driven clock at levels 1 to 8 for the baseline, closer and wider layouts.",
    [`${L8_JS}:239 updateTuning`, "lab/level8-model.js levelEight.tuning"],
    ["l8-tuning"],
  ),
  live(
    "l8-alternates",
    "Alternate Levels 6 and 7",
    `${L8}:77`,
    "Tide-screened alternates of the ring and the formation against their baselines.",
    [`${L8_JS}:281 showAlternates`, "lab/clock-designs.js clockDesigns.alternatives"],
    ["l8-alternates"],
  ),
  live(
    "l8-hollow-cluster",
    "A hollow galaxy of orbiting modules",
    `${L8}:87`,
    "A hollow cluster of orbiting modules and the lag of a clock held at its centre, edge and far outside.",
    [`${L8_JS}:298 showCluster`, "lab/clock-designs.js clockDesigns.cluster(inputs).loss(r)"],
    ["l8-hollow-cluster"],
    "The ten representative circular tracks in his canvas are a fixed drawing (level-8.js renderCluster) and are not redrawn.",
  ),
  live(
    "l8-scene-3d",
    "Level 8 in 3D",
    `${L8}:109`,
    "Twelve Level 7 formations on inclined orbits around a spinning black hole, with a nearby held clock.",
    [`${L8_JS}:402 renderScene`, "lab/level8-model.js levelEight.centers(data, t)"],
    ["l8-scene-3d"],
    "The inside view of one formation (childFrame, level-8.js:386) is his script's own transport drawing and is not redrawn.",
  ),
  live(
    "l8-tide-check",
    "How close can the full formation go?",
    `${L8}:115`,
    "Six stored tide checks: how much the inner formation's spacing drifts at each orbital radius.",
    [`${L8_CHECKS}:3 levelEightChecks`, "lab/level8-model.js levelEight.retained"],
    ["l8-tide-check", "l8-tide-check-lag"],
    "His 'Run selected tide check' button (levelEight.test, about a second) is not offered; the six stored runs are plotted.",
  ),
  live(
    "l8-passing-well-trace",
    "The passing well on a nearby clock",
    `${L8}:124`,
    "The lag the passing formations add to a clock held just outside their orbit.",
    [`${L8_JS}:435 sampleTrace`, "lab/level8-model.js levelEight.localContribution, .surfaceLoss, .centers"],
    ["l8-passing-well-trace"],
  ),
  // --- temporal-field-lab/orbits.html ---
  live(
    "orb-gravity",
    "Mutual gravity",
    `${ORB}:30`,
    "The saved N-body previews of 6, 7 or 12 bodies in four layouts, with three clock traces.",
    [
      `${ORB_JS}:34 setup`,
      `${TFL_DIR}/orbit-samples.js:1 integratedOrbits`,
      "lab/orbit-model.js orbitLab.integrateFrame, .potential, .probes",
    ],
    ["orb-gravity-scene", "orb-gravity-trace"],
  ),
  live(
    "orb-kerr",
    "Relativistic test orbits",
    `${ORB}:31`,
    "The same bodies as test orbits in a Kerr field, with the rider's mean lag and radial stability.",
    [`${ORB_JS}:124 kerrPoints`, "lab/orbit-model.js orbitLab.radialBench, .kerr"],
    ["orb-kerr-scene", "black-hole-orbit-clock"],
  ),
  live(
    "orb-driven",
    "Driven dual axes",
    `${ORB}:32`,
    "Bodies driven around two axes at chosen speed bounds, with the rider's lag and the dipole clock's swing.",
    [`${ORB_JS}:30 experiment → orbitLab.rateExperiment`, "lab/orbit-model.js orbitLab.drivenPoint"],
    ["orb-driven-scene", "orb-driven-trace", "orb-driven-dipole"],
    "His axis and frequency sweep table (ten more rateExperiment runs) is not plotted.",
  ),
  live(
    "orb-formation-tests",
    "Formation tests",
    `${ORB}:77`,
    "The ten saved integrations: contact or clear, periods tested and the largest radial excursion.",
    [`${ORB_JS}:317 fillTable`, `${TFL_DIR}/orbit-samples.js:1 integratedOrbits`],
    ["orb-formation-tests"],
  ),
];
