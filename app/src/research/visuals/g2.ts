// Group g2: the explainer GIFs from "Let the lattice go" to "One Temporal Emitter", redrawn from his
// functions and data files. Every number comes from `get(...)`; display choices are labelled.
import type { Series } from "@/plot/contract";
import {
  type Any,
  detailed,
  type LabGetter,
  lin,
  line,
  memo,
  memoLast,
  type PageEval,
  type PlotDef,
  RESOLUTION,
} from "../plot-def";
import type { Visual } from "./types";

const LATTICE = "assets/sim/lattice-data.js";
const INSPECTION = [LATTICE, "assets/sim/inspection-data.js", "assets/sim/inspection.js"];
const RING_DATA = "research-archive/temporal-field-tests/magnetic-lattice/simulation-data.js";

type P3 = number[];
const col = (P: P3[], k: number) => P.map((p) => p[k] ?? 0);
const pts = (label: string, P: P3[], size?: number, extra: Partial<Series> = {}): Series =>
  ({
    kind: "points",
    label,
    x: col(P, 0),
    y: col(P, 1),
    z: col(P, 2),
    ...(size ? { size } : {}),
    ...extra,
  }) as Series;
const path = (label: string, P: P3[], extra: Partial<Series> = {}): Series =>
  ({ kind: "line", label, x: col(P, 0), y: col(P, 1), z: col(P, 2), ...extra }) as Series;

/** One polyline that covers every segment by walking out and back along real segments only. */
export function wire(segs: P3[][]): P3[] {
  const key = (p: P3) => p.map((v) => v.toFixed(6)).join(",");
  const at = new Map<string, P3>();
  const next = new Map<string, { to: string; id: number }[]>();
  segs.forEach(([a, b], id) => {
    if (!a || !b) return;
    const ka = key(a);
    const kb = key(b);
    at.set(ka, a).set(kb, b);
    next.set(ka, [...(next.get(ka) ?? []), { to: kb, id }]);
    next.set(kb, [...(next.get(kb) ?? []), { to: ka, id }]);
  });
  const used = new Set<number>();
  const seen = new Set<string>();
  const out: P3[] = [];
  const walk = (k: string) => {
    seen.add(k);
    for (const e of next.get(k) ?? []) {
      if (used.has(e.id)) continue;
      used.add(e.id);
      out.push(at.get(e.to) as P3);
      if (!seen.has(e.to)) walk(e.to);
      out.push(at.get(k) as P3);
    }
  };
  const start = [...at.keys()][0];
  if (start) {
    out.push(at.get(start) as P3);
    walk(start);
  }
  return out;
}

// Colours sampled from his GIFs (hyper-time-cube.gif, lattice-release.gif, level-7-formation.gif).
const HIS = {
  blue: "#79c8fb", // chamber spheres, ring symbols
  gold: "#ffd18c", // chamber cores, ring centres
  frame: "#5b7894", // cube frame and lattice edges
  centre: "#405c79", // chamber discs
  ring: "#7fd5fa", // the twelve Time Rings of level-7-formation.gif
  sun: "#ffd699", // the central mass
  orbit: "#5b7894", // the dashed shared orbit
  pick: "#dceaf7", // the circled Ring 1
  clock: "#c7d7e6", // the empty centre
};

// When the label is the unit itself, the unit is shown once ("x [m]", not "x (m) [m]").
const box = (label: string, unit: string, half: number) => {
  const name = (axis: string) => (label === unit ? axis : `${axis} (${label})`);
  return {
    x: { label: name("x"), unit, range: [-half, half] as [number, number] },
    y: { label: name("y"), unit, range: [-half, half] as [number, number] },
    z: { label: name("z"), unit, range: [-half, half] as [number, number] },
  };
};

// --- Level 7 ---------------------------------------------------------------------------------------
// The explainer's Level 7 numbers come from assets/sim/orbital-levels.js, whose model is private to its
// closure. His archive page below loads a byte-identical copy, so the periods, spacing, mass ratio and
// clock lags are read from that page as he prints them. Body positions come from fieldLab's Level 6/7
// layouts, which have the same counts and orbit radii.
const OL = "research-archive/temporal-field-tests/orbital-levels/time_machine.html";
type Fact = [name: string, value: string];
type Probe = { id: string; label: string; rate: string; ratio: string };

/** His "1 − 3.345×10⁻⁶" readout as the lag fraction 3.345e-6 (seconds behind per distant second). */
const lagFraction = (text: string) => {
  const m = /([0-9.]+)×10([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)/.exec(text);
  const exponent = [...(m?.[2] ?? "")].map((c) => "-0123456789"["⁻⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(c)]).join("");
  return m ? Number(`${m[1]}e${exponent}`) : Number.NaN;
};

/**
 * His page at Level 6 and 7, read as pg.ts reads it: the #orbitHierarchyFacts rows, and for each
 * #clockProbe option at Level 7 his #clockRate and #clockRatio text after he draws. Nothing of his is
 * changed; the level he had is restored.
 */
function olLevel7(get: LabGetter) {
  return memo(get, "g2-ol-level7", () => {
    const P = get<PageEval>(`page:${OL}`);
    return JSON.parse(
      P<string>(`JSON.stringify((()=>{
        const lv=$('level'),sel=$('clockProbe'),box=$('orbitHierarchyFacts'),prev=lv.value;
        const facts=L=>{lv.value=String(L);orbitalLevels.switchLevel(L);orbitalLevels.draw(L);
          return [...box.children].map(c=>[c.querySelector('small').textContent,c.querySelector('strong').textContent]);};
        const facts6=facts(6),facts7=facts(7),ids=[...sel.options].map(o=>o.value),probes=[];
        for(const id of ids){
          sel.value=id;orbitalLevels.draw(7);
          probes.push({id,label:sel.selectedOptions[0].text,rate:$('clockRate').textContent,ratio:$('clockRatio').textContent});
        }
        sel.value=ids[0];orbitalLevels.draw(7);lv.value=prev;lv.onchange();
        return {facts6,facts7,probes};
      })())`),
    ) as { facts6: Fact[]; facts7: Fact[]; probes: Probe[] };
  });
}

function level7(get: LabGetter) {
  return memo(get, "g2-level7", () => {
    const F = get<Any>("fieldLab");
    const E = get<Any>("levelEight");
    const n6 = F.configuration(6, 0);
    const n7 = F.configuration(7, 0);
    const page = olLevel7(get);
    const fact = (facts: Fact[], name: string) => facts.find(([k]) => k === name)?.[1] ?? "";
    /** Planet masses in the Level 7 central mass: a ratio inside his fieldLab layout (1,000 rings × 207). */
    const planets: number = n7.primaryMass / n6.m;
    return {
      F,
      E,
      n6,
      n7,
      probes: page.probes,
      /** "28.3 hours", "3.01 years", "1 AU", "1000×": his page's own text. */
      period6: fact(page.facts6, "Orbital period"),
      period7: fact(page.facts7, "Orbital period"),
      spacing7: fact(page.facts7, "Neighbor spacing"),
      rings: fact(page.facts7, "Central mass / ring mass"),
      planets,
      /** kg, with the planet mass his page uses (ringExperiment.latticeMassKg). */
      primaryMass: planets * (get<Any>("ringExperiment").latticeMassKg as number),
    };
  });
}

/** Orbit guides at 1×: 193 of his snapshot phases (the earlier 97 stay in the set). */
const ORBIT_N = 193;
const pad = (v: number) => String(v).padStart(2, "0");
/** A clock that read 12:00:00 when it left, `behind` seconds late: the GIF's clock readout. */
const noonMinus = (behind: number) => {
  const s = 43200 - behind;
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${(s % 60).toFixed(2).padStart(5, "0")}`;
};
const SUPERSCRIPT = "⁻⁰¹²³⁴⁵⁶⁷⁸⁹";
/** 1.45×10²², the way his GIFs print powers of ten. */
const sci = (v: number, digits: number) => {
  const [mantissa, exponent] = v.toExponential(digits).split("e");
  const up = [...String(Number(exponent))].map((c) => SUPERSCRIPT["-0123456789".indexOf(c)]).join("");
  return `${mantissa}×10${up}`;
};

// --- Hyper Time Cube -------------------------------------------------------------------------------
function cubeFrame(get: LabGetter, radiusM: number, time: number, more: Any) {
  const S = get<Any>("clockRateSweepData");
  return get<Any>("chamberBeam").frame(
    get("fieldLab"),
    S,
    {
      lengthScale: 1,
      mass: S.massKg,
      control: true,
      channel: "extraLagPerHour",
      selected: S.readings.find((r: Any) => r.frequencyHz === 0.2),
      pattern: "sync",
      radiusM,
      ...more,
    },
    time,
  );
}

function nearest(C: P3[]) {
  let best = Number.POSITIVE_INFINITY;
  const d = (a: P3, b: P3) => Math.hypot(...a.map((v, i) => v - (b[i] ?? 0)));
  for (let i = 0; i < C.length; i++)
    for (let j = i + 1; j < C.length; j++) best = Math.min(best, d(C[i] as P3, C[j] as P3));
  const segs: P3[][] = [];
  for (let i = 0; i < C.length; i++)
    for (let j = i + 1; j < C.length; j++)
      if (d(C[i] as P3, C[j] as P3) < 1.05 * best) segs.push([C[i] as P3, C[j] as P3]);
  return { distance: best, segs };
}

function cubeParts(f: Any, which: "off" | "on"): Series[] {
  const all: Any[] = f.chambers.flatMap((c: Any) => c.sources);
  const of = (type: string) => all.filter((s) => s.type === type).map((s) => s[which] as P3);
  return [
    pts("six spheres per chamber", of("body"), 5, { color: HIS.blue }),
    pts("core magnets", of("core"), 3, { color: HIS.gold }),
  ];
}

// --- stasis-wave engine (one per reader) -----------------------------------------------------------
const stasis = (get: LabGetter) =>
  memo(get, "g2-stasis", () =>
    get<Any>("createStasisWave")(get("fieldLab"), get("emittedPulse"), get("temporalCrystal")),
  );
const crystalA = (design: string, lasers: string) => ({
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
const DESIGNS = [
  { design: "none", lasers: "standard", name: "Bare Temporal Crystal" },
  { design: "shell", lasers: "standard", name: "Temporal Mantle" },
  { design: "reflector", lasers: "mirror", name: "Temporal Reflectors" },
] as const;
/** His analyze() at the toolkit's analysis radius (lab/viewer.js:1458) and its own default quadrature. */
export function lagPerWatt(get: LabGetter, i: number) {
  const d = DESIGNS[i] ?? DESIGNS[0];
  return memo(get, `g2-lag-per-watt-${i}`, () =>
    stasis(get).analyze(crystalA(d.design, d.lasers), { radial: 28, radius: 46 }),
  );
}

const single = (get: LabGetter, frequency: number) =>
  memo(get, `g2-single-${frequency}`, () =>
    get<Any>("emittedPulse").model(
      { geometry: "single", timing: "flat", frequency, coupling: "square" },
      get<Any>("fieldLab").C,
    ),
  );
/** The cut's grid at 1×: 0.6875 m, the GIF-era 81 × 81 points kept. */
const CUT_N = 161;
/** His pulse-frequency select (time_machine.html:112): 25, 50 (selected) and 100 MHz. */
const frequencyParam = {
  id: "frequency",
  sym: "f" as const,
  label: "frequency (Hz)",
  min: 25e6,
  max: 100e6,
  value: 50e6,
  options: [
    { value: 25e6, label: "25 MHz" },
    { value: 50e6, label: "50 MHz" },
    { value: 100e6, label: "100 MHz" },
  ],
};
/**
 * The GIF's clock run continuously: its 63 frames of 0.07 s put frame f at 180 f / 62 ns after firing,
 * so the clock gains 180 ns in 62 × 0.07 s, then holds at 180 ns to the end of the 5.29 s loop.
 */
export const firingNs = (t: number) => Math.min(180, (180 * (((t % 5.29) + 5.29) % 5.29)) / (62 * 0.07));
/** One cut's grid of his at() paths, built once per frequency and resolution. */
const cutPaths = (get: LabGetter, frequency: number, n: number) =>
  memoLast(get, "g2-cut-paths", `${frequency}:${n}`, () => {
    const m = single(get, frequency);
    const out: Any[] = [];
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const x = -55 + (110 * i) / (n - 1);
        const y = -55 + (110 * j) / (n - 1);
        out.push({ path: m.at([x, y, 0]), r: Math.hypot(x, y) });
      }
    return out;
  });

export const defs: PlotDef[] = [
  // lattice-release.gif
  {
    id: "lattice-release-scene",
    title: "Let the Planetary Time Lattice go",
    topics: ["planetary-lattice"],
    source: { file: LATTICE },
    calls:
      "latticeTest.sites × latticeTest.frames[i].spacingAU, latticeTest.edges, frames[i].{years, centerNsHour, compactness}, holdingForceN, magneticSupportRatio",
    extraScripts: [LATTICE],
    dims: 3,
    animate: true,
    axes: box("AU", "AU", 1.05),
    note: "Released from rest: gravity pulls every ring toward the middle. His precomputed release run (193 frames, generator research-archive/temporal-field-tests/magnetic-lattice/interplanetary-3d/calculate.py), on the GIF's timeline: 80 frames of 0.06 s, GIF frame n showing his frame n × 192/70, the last ten holding his final frame. Every one of his frames is shown in turn (the GIF skips about two of every three); positions are never interpolated between his frames. Each point is one seven-planet ring with its central mass.",
    series: (get, _p, t) => {
      const T = get<Any>("latticeTest");
      const last = T.frames.length - 1;
      // every one of his frames in turn: GIF frame n (0.06 s) is his frame n × 192/70, the last ten hold
      const n = Math.min(70, (((t % 4.8) + 4.8) % 4.8) / 0.06);
      const i = Math.min(last, Math.round((n * last) / 70));
      const f = T.frames[i];
      const P: P3[] = T.sites.map((s: P3) => s.map((v) => v * f.spacingAU));
      return [
        path(
          `Holding the shape would take ${sci(T.holdingForceN, 2)} N on every ring. Magnets supply ${sci(T.magneticSupportRatio, 1)} of it.`,
          wire(T.edges.map(([a, b]: number[]) => [P[a ?? 0] as P3, P[b ?? 0] as P3])),
          { color: HIS.frame },
        ),
        pts(
          `Twelve Time Rings · Spacing between rings ${f.spacingAU.toFixed(3)} AU · Since release ${f.years.toFixed(2)} years`,
          P,
          6,
          { color: HIS.blue },
        ),
        pts(
          `Clock at the empty center ${Math.round(f.centerNsHour).toLocaleString("en-US")} ns/h · Compactness (1 = black hole) ${f.compactness.toExponential(1)} · Too small to show on the bar.`,
          [[0, 0, 0]],
          3,
          { sym: "Lam", color: HIS.clock },
        ),
      ];
    },
  },
  // spin-wont-help.gif (the held-still half)
  {
    id: "lattice-pull-held-still",
    title: "Held still: the pull left over on each ring",
    topics: ["planetary-lattice"],
    source: { file: LATTICE },
    calls: "−latticeTest.shapeCoefficient × latticeTest.sites[i], latticeTest.edges, latticeTest.frames[192]",
    extraScripts: [LATTICE],
    dims: 3,
    axes: box("AU", "AU", 1.05),
    note: "His generator (interplanetary-3d/calculate.py:149-157) checks that the gravity of the other eleven rings on each ring is −shapeCoefficient × its site vector, in units of G·M/AU². Arrows are drawn at 0.1 AU per G·M/AU², a display scale (the GIF states none). The spinning panel of the GIF is not computed anywhere in his code or data and is not drawn.",
    series: (get) => {
      const T = get<Any>("latticeTest");
      const P: P3[] = T.sites;
      const last = T.frames[T.frames.length - 1];
      return [
        path(
          `Released, it shrinks from ${T.frames[0].spacingAU.toFixed(0)} AU to ${last.spacingAU.toFixed(3)} AU in ${last.years.toFixed(2)} years`,
          wire(T.edges.map(([a, b]: number[]) => [P[a ?? 0] as P3, P[b ?? 0] as P3])),
        ),
        pts("12 rings, held still", P, 6),
        {
          kind: "vectors",
          label: "Arrows show the pull left over on each ring, from the gravity of the other eleven.",
          origins: Float32Array.from(P.flat()),
          dirs: Float32Array.from(P.flat(), (v) => -0.1 * T.shapeCoefficient * v),
        },
      ];
    },
  },
  // level-7-formation.gif, left panel
  {
    id: "level-7-formation",
    title: "The whole formation: a bit wider than Mars's orbit",
    topics: ["ring-array"],
    source: { file: "assets/sim/orbital-levels.js", lines: [47, 61] },
    calls:
      "his page's #orbitHierarchyFacts at #level 6 and 7 after orbitalLevels.draw(level) (Orbital period, Neighbor spacing, Central mass / ring mass); positions fieldLab.snapshot(fieldLab.configuration(7,0), phase).bodies; Suns = fieldLab.configuration(7,0).primaryMass / configuration(6,0).m × ringExperiment.latticeMassKg / levelEight.SUN; orbit guide at 192·detail + 1 phases",
    extraScripts: [RING_DATA],
    pages: [OL],
    params: [RESOLUTION],
    dims: 3,
    animate: true,
    axes: box("AU", "AU", 2.2),
    note: "The periods, the spacing and the 1,000 are the text his Level 6 and Level 7 pages print (the model in orbital-levels.js is private). Positions are fieldLab's Level 7 layout, which has the same twelve rings on the same orbit. One trip around the centre is played in 4.8 s, as in the GIF (80 frames of 0.06 s). Positions are to scale; dot sizes are not.",
    series: (get, p, t) => {
      const m = level7(get);
      const AU: number = m.E.AU;
      const au = (b: Any): P3 => b.p.map((v: number) => v / AU);
      const n = detailed(p, ORBIT_N);
      const guide = memoLast(get, "g2-l7-orbit", String(n), () =>
        lin(0, m.n7.count, n).map((ph) => au(m.F.snapshot(m.n7, ph).bodies[1])),
      );
      const bodies: Any[] = m.F.snapshot(m.n7, ((t / 4.8) % 1) * m.n7.count).bodies;
      const rings = bodies.filter((b) => b.type === "ring").map(au);
      // his two printed periods, as a ratio in the same unit
      const trips = (Number.parseFloat(m.period7) * m.E.YEAR) / 3600 / Number.parseFloat(m.period6);
      return [
        path(`Ring around the center ${m.period7}`, guide, { dashed: true, color: HIS.orbit }),
        pts(
          `Central mass: ${Number.parseFloat(m.rings).toLocaleString("en-US")} rings, about ${(m.primaryMass / m.E.SUN).toFixed(2)} Suns`,
          [au(bodies[0])],
          12,
          { color: HIS.sun },
        ),
        pts(`Twelve rings, ${m.spacing7} apart`, rings.slice(1), 5, { color: HIS.ring }),
        pts(`Ring 1 · ≈${trips.toFixed(0)} inner orbits per trip around the center`, rings.slice(0, 1), 7, {
          color: HIS.pick,
        }),
      ];
    },
  },
  // level-7-formation.gif, inset
  {
    id: "level-7-ring-one",
    title: "Inside Ring 1",
    topics: ["ring-array", "time-ring"],
    source: { file: "assets/sim/orbital-levels.js", lines: [47, 61] },
    calls:
      "his page's #orbitHierarchyFacts at #level 6 after orbitalLevels.draw(6) (Orbital period); positions fieldLab.snapshot(fieldLab.configuration(6,0), phase).bodies; orbit guide at 192·detail + 1 phases",
    pages: [OL],
    params: [RESOLUTION],
    dims: 3,
    animate: true,
    axes: box("10³ km", "10³ km", 330),
    note: "The period is the text his Level 6 page prints. Positions are fieldLab's seven-planet ring, the same 300,000 km orbit. One orbit is played in 4 s: slowed far below its true pace beside the formation plot, as in the GIF. Positions are to scale; dot sizes are not.",
    series: (get, p, t) => {
      const m = level7(get);
      const km = (b: Any): P3 => b.p.map((v: number) => v / 1e6);
      const n = detailed(p, ORBIT_N);
      const guide = memoLast(get, "g2-l6-orbit", String(n), () =>
        lin(0, m.n6.count, n).map((ph) => km(m.F.snapshot(m.n6, ph).bodies[1])),
      );
      const bodies: Any[] = m.F.snapshot(m.n6, ((t / 4) % 1) * m.n6.count).bodies;
      return [
        path(`Planets around their ring ${m.period6}`, guide, { dashed: true }),
        pts("Ring 1's central mass", [km(bodies[0])], 8),
        pts("Seven planets", bodies.filter((b) => b.type === "planet").map(km), 5),
      ];
    },
  },
  // level-7-clocks.gif
  {
    id: "level-7-clocks",
    title: "A year on the Time Ring Array",
    topics: ["ring-array"],
    source: { file: "assets/sim/orbital-levels.js", lines: [162, 222] },
    calls:
      "his page's #clockRatio text at #level 7, #clockProbe core7, after orbitalLevels.draw(7) (clockCompare.update({lagPerHour})): 1 − 3.345×10⁻⁶; behind = 3.345e-6 × days × fieldLab.DAY",
    pages: [OL],
    animate: true,
    axes: {
      x: { label: "distant days", sym: "t", unit: "days", range: [0, 365.25] },
      y: { label: "seconds behind the distant observer", sym: "Lam", unit: "s" },
    },
    note: "Compare both clock readings at distant noon. The gap grows a little each day. The rate is the four-digit ratio his page prints for the Level 7 central-mass clock (1 − 3.345×10⁻⁶; his clockModel() is private to orbital-levels.js), which is the rate the GIF's own readouts use. GIF timeline: 70 frames of 0.125 s, frame k at distant day round(365.25 k / 69), then the 'one distant year' frames held for the rest of the 13 s loop; like the GIF, they show the day-365 readings. Between the GIF's frames the readout steps one distant noon at a time.",
    series: (get, _p, t) => {
      const m = level7(get);
      const DAY: number = m.F.DAY;
      const year = m.E.YEAR / DAY;
      const core = lagFraction(m.probes.find((q) => q.id === "core7")?.ratio ?? "");
      // the GIF's frame clock run continuously; the readout is taken at each distant noon
      const k = Math.min(70, (((t % 13.01) + 13.01) % 13.01) / 0.125);
      const final = k >= 70;
      // the GIF's "one distant year" frames keep the day-365 readings
      const d = Math.round((year * Math.min(k, 69)) / 69);
      const behind = core * d * DAY;
      // the year badge prints minutes and seconds, the daily readout seconds
      const late = final
        ? `${Math.floor(behind / 60)} min ${(behind % 60).toFixed(1)} s`
        : `${behind.toFixed(1)} s`;
      return [
        line(
          final
            ? `Clock on the central mass (${m.planets.toLocaleString("en-US", { maximumFractionDigits: 0 })} planets' worth of mass below it). Ten years there would leave you about ${((core * 10 * m.E.YEAR) / 60).toFixed(1)} minutes younger than everyone far away.`
            : `Clock on the central mass (${m.planets.toLocaleString("en-US", { maximumFractionDigits: 0 })} planets' worth of mass below it): it loses ${(core * 3600e3).toFixed(1)} milliseconds per distant hour, or ${((core * m.E.YEAR) / 60).toFixed(2)} minutes per distant year`,
          [0, year],
          (x) => core * x * DAY,
          { sym: "Lam" },
        ),
        {
          kind: "hline",
          label: `Distant observer · At rest, far outside the formation · 12:00:00 · ${final ? "one distant year" : `day ${d} on this clock`}`,
          y: 0,
        },
        {
          kind: "points",
          label: `${final ? "After one distant year · " : ""}Clock on the central mass ${noonMinus(behind)} · ${late} behind`,
          x: [d],
          y: [behind],
          size: 6,
        },
      ];
    },
  },
  // black-hole-check.gif
  {
    id: "black-hole-check",
    title: "Check the central mass for a horizon",
    topics: ["ring-array"],
    source: { file: "lab/level8-model.js", lines: [23, 30] },
    animate: true,
    calls:
      "levelEight.setup({mass: M / levelEight.SUN, spin: 0}).horizon vs fieldLab.configuration(7,0).primaryRadius, M = configuration(7,0).primaryMass / configuration(6,0).m × ringExperiment.latticeMassKg",
    extraScripts: [RING_DATA],
    axes: {
      x: { label: "radius", sym: "r", unit: "km", scale: "log", range: [1, 1e6] },
      y: { label: "", range: [-1, 1] },
    },
    note: "The Schwarzschild radius is his own horizon formula (levelEight.setup) for a non-spinning body of the central mass: 207,000 planets of his benchmark planet mass (ringExperiment.latticeMassKg, the mass the explainer's Level 7 uses). The model radius is his Level 7 primaryRadius. Same mass in both markers.",
    series: (get, _p, t) => {
      const m = level7(get);
      const suns = m.primaryMass / m.E.SUN;
      const rs = m.E.setup({ mass: suns, spin: 0 }).horizon / 1000;
      const R = m.n7.primaryRadius / 1000;
      // the GIF's two frames: Schwarzschild radius highlighted for 1.74 s, then the model radius for 2.91 s
      const first = t % 4.65 < 1.74;
      const stem = (label: string, r: number, on: boolean, sym: "rg" | "r"): Series[] => [
        { kind: "line", label, x: [r, r], y: [0, on ? 0.45 : 0.3], sym },
        { kind: "points", label: `${label} marker`, x: [r], y: [on ? 0.45 : 0.3], size: on ? 9 : 5, sym },
      ];
      return [
        {
          kind: "line",
          label: `The modeled radius is about ${Number((R / rs).toPrecision(2)).toLocaleString("en-US")} times larger. Same mass in both comparisons: about ${suns.toFixed(2)} Suns. A radius comparison in the spherical model. The central body stays at its modeled size.`,
          x: [rs, R],
          y: [-0.3, -0.3],
        },
        ...stem(`Schwarzschild radius ${rs.toFixed(2)} km`, rs, first, "rg"),
        ...stem(`Radius in the model ${R.toLocaleString("en-US")} km`, R, !first, "r"),
      ];
    },
  },
  // nested-zoom.gif, step 1
  {
    id: "nested-zoom-formation",
    title: "The formation: twelve rings around one central mass",
    topics: ["ring-array"],
    source: { file: "lab/model.js", lines: [174, 260] },
    calls:
      "fieldLab.snapshot(fieldLab.configuration(7,0), phase).bodies / levelEight.AU; orbit at 192·detail + 1 phases",
    params: [RESOLUTION],
    dims: 3,
    axes: box("AU", "AU", 2.2),
    note: "fieldLab's Level 7 layout of the twelve rings (the explainer's Level 7 model in orbital-levels.js is private), still at phase 0; the dashed line is the shared orbit. Positions to scale; dot sizes are not.",
    series: (get, p) => {
      const F = get<Any>("fieldLab");
      const AU: number = get<Any>("levelEight").AU;
      const n7 = F.configuration(7, 0);
      const au = (b: Any): P3 => b.p.map((v: number) => v / AU);
      const bodies: Any[] = F.snapshot(n7, 0).bodies;
      return [
        path(
          "orbit",
          lin(0, n7.count, detailed(p, ORBIT_N)).map((ph) => au(F.snapshot(n7, ph).bodies[1])),
          { dashed: true },
        ),
        pts("One central mass", [au(bodies[0])], 9),
        pts("Twelve rings", bodies.filter((b) => b.type === "ring").map(au), 5),
      ];
    },
  },
  // nested-zoom.gif, step 2
  {
    id: "nested-zoom-ring",
    title: "One ring: seven planets around their own center",
    topics: ["ring-array", "time-ring"],
    source: { file: "assets/sim/inspection.js", lines: [33, 47] },
    calls: "latticeInspection.scene(['0']).{bodies, guides}",
    extraScripts: INSPECTION,
    dims: 3,
    axes: box("ring radii", "", 1.22),
    note: "His inspection scene in its own units (ring radius = 1); dot sizes are not to scale.",
    series: (get) => {
      const S = get<Any>("latticeInspection").scene(["0"]);
      const of = (kind: string): P3[] => S.bodies.filter((b: Any) => b.kind === kind).map((b: Any) => b.p);
      return [
        path("orbit", S.guides[0].path, { dashed: true }),
        pts("Their own center", of("core"), 9),
        pts("Seven planets", of("planet"), 5),
      ];
    },
  },
  // nested-zoom.gif, step 3
  {
    id: "nested-zoom-planet",
    title: "One planet: 390 sampled sites in two layers",
    topics: ["ring-array", "time-planet"],
    source: { file: "assets/sim/inspection.js", lines: [52, 58] },
    calls: "latticeInspection.scene(['0','0']).bodies",
    extraScripts: INSPECTION,
    dims: 3,
    axes: box("planet radii", "", 1.15),
    note: "His inspection scene in its own units (planet radius = 1): the sampled sites of inspectionData, one series per layer.",
    series: (get) => {
      const S = get<Any>("latticeInspection").scene(["0", "0"]);
      const of = (kind: string): P3[] => S.bodies.filter((b: Any) => b.kind === kind).map((b: Any) => b.p);
      return [
        pts(`${S.bodies.length} sampled sites in two layers · inner layer`, of("inner"), 2.5),
        pts("outer layer", of("outerBand"), 2.5),
      ];
    },
  },
  // nested-zoom.gif, step 4
  {
    id: "nested-zoom-chamber",
    title: "One chamber: six heavy spheres and four magnets",
    topics: ["ring-array", "time-chamber"],
    source: { file: "lab/model.js", lines: [43, 67] },
    calls: "fieldLab.chamberLocal(t, 5, 'traveling')",
    dims: 3,
    animate: true,
    axes: box("m", "m", 2.4),
    note: "The simulator's own chamber motion (one 5 s display cycle, the s = 5 chamber). Dot sizes are not to scale.",
    series: (get, _p, t) => {
      const parts: Any[] = get<Any>("fieldLab").chamberLocal(t % 5, 5, "traveling");
      const of = (type: string): P3[] => parts.filter((q) => q.type === type).map((q) => q.p);
      return [
        pts("Six heavy spheres", of("body"), 9),
        pts("Core Magnet", of("core"), 5),
        pts("Three outer magnets", of("magnet"), 4),
      ];
    },
  },
  // nested-zoom.gif, step 5
  {
    id: "nested-zoom-magnet",
    title: "One magnet: still spinning, exactly like the first step",
    topics: ["ring-array", "time-chamber"],
    source: { file: "lab/model.js", lines: [58, 59] },
    calls: "fieldLab.chamberLocal(t, 5, 'traveling') core: p, n (spin axis)",
    dims: 3,
    animate: true,
    axes: box("magnet radii", "", 1.5),
    note: "The Core Magnet of the simulator's own chamber motion, centred, with its spin axis n as it turns (one 5 s display cycle, as in the chamber step). Drawn in units of its radius r; the cylinder is drawn as its axis.",
    series: (get, _p, t) => {
      const core = (get<Any>("fieldLab").chamberLocal(t % 5, 5, "traveling") as Any[]).find(
        (q) => q.type === "core",
      );
      const n: P3 = core.n;
      return [path("spin axis", [n.map((v) => -v), n]), pts("One magnet", [[0, 0, 0]], 9)];
    },
  },
  // swing-cancels.gif
  {
    id: "swing-cancels",
    title: "How a swing can change the average",
    topics: ["rule-2"],
    source: { file: "lab/emitted-pulse.js", lines: [112, 122] },
    calls:
      "emittedPulse.model({geometry:'single', timing:'flat', frequency:50e6, coupling:'square'}, fieldLab.C): 1 − lag(A·cos θ) at 320·detail + 1 points, 1 − steadyLag(A)",
    params: [RESOLUTION],
    animate: true,
    axes: {
      x: { label: "time (cycles)", sym: "t" },
      y: { label: "clock rate", sym: "nu", unit: "s/s", range: [0, 1.5] },
    },
    note: "The curve uses his toy square-root clock formula. The dial varies its input. This plot describes one clock formula. It says nothing about a collapse threshold. Timeline of the GIF, read from its frames: 79 frames of 0.08 s; at frame f the swing size is 0.5 × smoothstep(f / 48) and the curve has slid f / 18 of a cycle; frames 59 to 78 hold frame 59. Here f runs continuously between the GIF's frames.",
    series: (get, p, t) => {
      const m = single(get, 50e6);
      // rounded to 1e-9 so the GIF's frame times land exactly on its frames
      const f = Math.min(59, Math.round(((((t % 6.32) + 6.32) % 6.32) / 0.08) * 1e9) / 1e9);
      const u = Math.min(1, f / 48);
      const A = 0.5 * u * u * (3 - 2 * u);
      const mean = m.steadyLag(A) as number;
      return [
        line(
          `Swing size ±${A.toFixed(2)}`,
          lin(0, 4, detailed(p, 321)),
          (x) => 1 - m.lag(A * Math.cos(2 * Math.PI * (x - f / 18))),
          {
            sym: "nu",
          },
        ),
        {
          kind: "hline",
          label: `average · Average clock rate ${(1 - mean).toFixed(4)} s/s · Lost per hour: ${(3600 * mean).toFixed(0)} s`,
          y: 1 - mean,
        },
        { kind: "hline", label: "1 s/s", y: 1 },
      ];
    },
  },
  // exchange-rates.gif
  {
    id: "exchange-rates",
    title: "Rate 1: three compact wave models at the same input power",
    topics: ["rule-3", "temporal-reflector", "mantle-and-store"],
    source: { file: "lab/stasis-wave.js", lines: [309, 336] },
    calls:
      "createStasisWave(fieldLab, emittedPulse, temporalCrystal).analyze({...crystalA, design, lasers}, {radial: 28, radius: 46}).lagPerW for design 'none', 'shell' and 'reflector' (mirror lasers), each ÷ the 'none' value",
    heavy: true,
    slowSeconds: 50,
    axes: {
      x: {
        label: "model (0 Bare Temporal Crystal, 1 Temporal Mantle, 2 Temporal Reflectors)",
        range: [-0.5, 2.5],
      },
      y: { label: "rate 1: clock lag per watt, × Bare Temporal Crystal", scale: "log", range: [0.5, 5e4] },
    },
    note: "Crystal A (simple cubic, spacing 2.818 m, radius 11 m, strength 5, 50 MHz; 250 sites) bare, with his 712-site shell design and with his 4,738-site reflector design (mirror lasers), at the toolkit's analysis radius 46 m. The three are always solved, in this order: about 6 s, 9 s and 35 s. The multipliers compare ideal compact wave models at the same input power.",
    series: (get) => {
      const all = DESIGNS.map((_, i) => lagPerWatt(get, i));
      const bare: number = all[0].lagPerW;
      return DESIGNS.map((d, i): Series => {
        const ratio = all[i].lagPerW / bare;
        return {
          kind: "points",
          label: `×${ratio.toLocaleString("en-US", { maximumFractionDigits: ratio < 100 ? 1 : 0 })} ${d.name}`,
          x: [i],
          y: [ratio],
          size: 9,
        };
      });
    },
  },
  // new-base-time-chamber.gif, one def per panel
  ...(
    [
      [
        "base-chamber-staggered",
        "traveling",
        "Staggered by a third of a cycle: first symmetric harmonic cancels",
      ],
      ["base-chamber-in-step", "sync", "All three pairs breathe in step: first symmetric harmonic adds"],
    ] as const
  ).map(
    ([id, pattern, title]): PlotDef => ({
      id,
      title,
      topics: ["breathing-chamber", "time-chamber"],
      source: { file: "lab/model.js", lines: [37, 67] },
      calls: `fieldLab.chamberLocal(t, 5, '${pattern}')`,
      dims: 3,
      animate: true,
      axes: box("m", "m", 2.4),
      note: "His chamber at s = 5, one breath per 5 s display cycle (really 50 MHz). The stroke in the label is the largest and smallest sphere distance his function gives over one cycle. His function also turns the whole chamber, which the GIF's flat sketch leaves out. Dot sizes are not to scale.",
      series: (get, _p, t) => {
        const F = get<Any>("fieldLab");
        const parts: Any[] = F.chamberLocal(t % 5, 5, pattern);
        const of = (type: string): P3[] => parts.filter((q) => q.type === type).map((q) => q.p);
        const reach = memo(get, `g2-chamber-reach-${pattern}`, () => {
          const r = lin(0, 5, 201).map((time) =>
            Math.hypot(...(F.chamberLocal(time, 5, pattern).find((q: Any) => q.type === "body").p as P3)),
          );
          return [Math.min(...r), Math.max(...r)] as const;
        });
        return [
          path(
            "spokes",
            of("body").flatMap((q) => [[0, 0, 0], q]),
            { dashed: true },
          ),
          pts(
            `Six spheres, ±${((reach[1] - reach[0]) / 2).toFixed(2)} m at ${((reach[1] + reach[0]) / 2).toFixed(2)} m`,
            of("body"),
            9,
          ),
          pts("core magnet", of("core"), 5),
          pts("three outer magnets", of("magnet"), 4),
        ];
      },
    }),
  ),
  // hyper-time-cube.gif
  {
    id: "hyper-time-cube-geometry",
    title: "Meet the Hyper Time Cube: assembled geometry",
    topics: ["hyper-time-cube"],
    source: { file: "lab/chamber-beam.js", lines: [5, 62] },
    calls:
      "chamberBeam.frame(fieldLab, clockRateSweepData, {lengthScale: 1, pattern: 'sync', radiusM, stationary: true, …}, 0).chambers",
    params: [
      {
        id: "radiusM",
        sym: "r",
        label: "radiusM: center to chamber (m)",
        min: 4.826,
        max: 10,
        step: 0.002,
        value: 7,
      },
    ],
    dims: 3,
    axes: box("m", "m", 9.5),
    note: "Twelve Time Chambers on his icosahedron directions (each drawn with its core magnet and six spheres, as the GIF's glyph), frozen at time 0 (stationary: true), so the spheres sit at the outer end of their stroke. The slider's low end is his study radius clockRateSweepData.radiusM. Dot sizes are not to scale.",
    series: (get, p) => {
      const F = get<Any>("fieldLab");
      const f = cubeFrame(get, p.radiusM, 0, { stationary: true });
      const C: P3[] = f.chambers.map((c: Any) => c.center);
      const n = nearest(C);
      const across = 2 * (f.radius + F.configuration(1, 0).envelope);
      return [
        path(`${n.distance.toFixed(2)} m between neighboring centers`, wire(n.segs), { color: HIS.frame }),
        pts(`${f.radius.toFixed(2)} m to each chamber center · About ${across.toFixed(1)} m across`, C, 3, {
          color: HIS.centre,
        }),
        ...cubeParts(f, "off"),
      ];
    },
  },
  // hyper-time-cube-emitter.gif
  {
    id: "hyper-time-cube-emitter",
    title: "One Temporal Emitter: two radial motions",
    topics: ["hyper-time-cube"],
    source: { file: "lab/chamber-beam.js", lines: [24, 62] },
    calls:
      "chamberBeam.frame(fieldLab, clockRateSweepData, {lengthScale: 1, control: true, pattern: 'sync', radiusM: 7, cornerStroke, selected: the 0.2 Hz reading}, t).chambers",
    params: [
      {
        id: "cornerStroke",
        label: "cornerStroke: slide of each chamber (m)",
        min: 0,
        max: 0.25,
        step: 0.01,
        value: 0.25,
      },
    ],
    dims: 3,
    animate: true,
    axes: box("m", "m", 9.5),
    note: "All twelve chambers slide along their radial lines by cornerStroke (true size here, the GIF enlarges it) while the six spheres in each breathe, one cycle of both per 4.8 s GIF loop, standing in for 50 MHz (the 0.2 Hz reading matches his sphere cycle). His frame also pitches the whole cube slowly (±0.16 rad at 0.1 Hz). The dashed guide lines run ± cornerStroke along each chamber's direction. Ghost points are the same directions at the resting radius. The combined radiation of the two motions is not solved in his material.",
    series: (get, p, t) => {
      // one GIF loop (60 frames, 4.8 s) is one 5 s cycle of his frame; his slow pitch is back at 0 at both ends
      const time = ((t / 4.8) % 1) * 5;
      const f = cubeFrame(get, 7, time, { cornerStroke: p.cornerStroke });
      const ahead = cubeFrame(get, 7, time + 1e-3, { cornerStroke: p.cornerStroke });
      const C: P3[] = f.chambers.map((c: Any) => c.center);
      const at = (c: Any, r: number): P3 => c.direction.map((v: number) => v * r);
      const rest: P3[] = f.chambers.map((c: Any) => at(c, f.radius));
      const way = ahead.chambers[0].stroke >= f.chambers[0].stroke ? "outward" : "inward";
      return [
        path("icosahedron edges between the moving centers", wire(nearest(C).segs), { color: HIS.frame }),
        ...f.chambers.map((c: Any) =>
          path(
            "radial guide line (± cornerStroke)",
            [at(c, f.radius - p.cornerStroke), at(c, f.radius + p.cornerStroke)],
            {
              dashed: true,
            },
          ),
        ),
        pts("Ghost outline marks the resting position.", rest, 2, { color: HIS.frame }),
        pts(`All 12 sliding ${way}`, C, 3.5, { color: HIS.centre }),
        ...cubeParts(f, "on"),
      ];
    },
  },
  // one-temporal-emitter.gif, left panel
  {
    id: "one-emitter-pulse-cut",
    title: "A four-cycle pulse spreads from the model's point source",
    topics: ["hyper-time-cube"],
    source: { file: "lab/emitted-pulse.js", lines: [43, 92] },
    calls:
      "emittedPulse.model({geometry:'single', timing:'flat', frequency, coupling:'square'}, fieldLab.C).at([x, y, 0]).sample(T), on a (160·detail + 1)² grid",
    params: [frequencyParam, RESOLUTION],
    animate: true,
    aspect: "equal",
    axes: { x: { label: "x", unit: "m" }, y: { label: "y", unit: "m" } },
    note: "A cut through z = 0, 0 to 180 ns after firing on the GIF's clock (63 frames of 0.07 s, 180/62 ns apart, the last held), run continuously. Blue and gold mark the positive and negative parts of the wave. The colour is ψ × r: his wave value multiplied by the distance from the emitter so the 1/r falloff does not hide the outer ripples (display scaling; ψ itself is relative, his source amplitude is an arbitrary 0.45). Within 0.35 m of the emitter his at() gives no value.",
    series: (get, p, t) => {
      const m = single(get, p.frequency);
      const T = firingNs(t) * 1e-9;
      const e: P3 = m.emitters[0].p;
      const n = detailed(p, CUT_N);
      const paths = cutPaths(get, p.frequency, n);
      // ψ·r at the crest of his pulse, read off his own at(): one colour range for the whole loop
      const peak = memo(get, `g2-cut-peak-${p.frequency}`, () => {
        const q = m.at([(e[0] ?? 0) + 1, e[1] ?? 0, 0]);
        return q.sample(q.earliest + m.pulseWidth / 2, true);
      });
      const v = new Float32Array(n * n);
      for (let i = 0; i < v.length; i++) {
        const q = paths[i];
        v[i] = (q.path?.sample(T) ?? 0) * q.r;
      }
      return [
        {
          kind: "heatmap",
          sym: "psi",
          label: `ψ·r · ${(T * 1e9).toFixed(1)} ns after firing`,
          nx: n,
          ny: n,
          x: [-55, 55],
          y: [-55, 55],
          v,
          colormap: "wave-blue-gold",
          range: [-peak, peak],
        },
        {
          kind: "points",
          label: "Emitter at center",
          x: [e[0] ?? 0],
          y: [e[1] ?? 0],
          size: 4,
          color: HIS.pick,
        },
      ];
    },
  },
  // one-temporal-emitter.gif, right panel
  {
    id: "one-emitter-source-trace",
    title: "What the source does: four cycles, then silence",
    topics: ["hyper-time-cube"],
    source: { file: "lab/emitted-pulse.js", lines: [43, 92] },
    calls:
      "emittedPulse.model({geometry:'single', timing:'flat', frequency, coupling:'square'}, fieldLab.C).at([0.5, 0, 0]).sample(t + 0.5 / fieldLab.C), every 0.25 / detail ns",
    params: [frequencyParam, RESOLUTION],
    animate: true,
    axes: {
      x: { label: "time after firing", sym: "t", unit: "ns", range: [0, 87] },
      y: { label: "wave ψ, 0.5 m from the emitter", sym: "psi", range: [-1, 1] },
    },
    note: "His wave sampled 0.5 m from the point source, with the 0.5 m travel time taken off so the trace starts at firing (its shape is the source's four cycles; its height carries his 1/r at 0.5 m). It is drawn up to the current time, on the same clock as the cut, and stops at his pulseWidth: four cycles, then silence. The 0 to 87 ns axis is the GIF's span, measured from its pixels (the trace grows 3.27 px per ns over a 285 px axis); at 25 MHz the 160 ns pulse runs past it.",
    series: (get, p, t) => {
      const m = single(get, p.frequency);
      const C: number = get<Any>("fieldLab").C;
      const a = m.at([0.5, 0, 0]);
      const f = (ns: number) => a.sample(ns * 1e-9 + 0.5 / C) as number;
      const now = firingNs(t);
      const end = Math.min(now, m.pulseWidth * 1e9);
      const x = [...lin(0, 180, detailed(p, 721)).filter((ns) => ns <= end), end];
      return [{ kind: "line", label: `${now.toFixed(1)} ns after firing`, x, y: x.map(f), sym: "psi" }];
    },
  },
];

const gif = (line: number) => `index.html:${line}`;

export const visuals: Visual[] = [
  {
    id: "lattice-release.gif",
    kind: "gif",
    title: "Let the Planetary Time Lattice go",
    where: gif(359),
    shows:
      "Twelve ring symbols joined by 24 lines (a cuboctahedron) shrink toward a centre dot from 1.000 AU to 0.041 AU over 3.71 years, then hold. Side panel readouts: Spacing between rings (AU), Since release (years), Clock at the empty center (ns/h), Compactness (1 = black hole) with an empty bar and 'Too small to show on the bar'. Footer: holding force 1.45×10²² N on every ring, magnets supply 6.4×10⁻¹⁷ of it. No axes, no controls.",
    live: "3D scene in AU: his 12 sites scaled by each frame's spacing, his 24 edges, the centre point, on the GIF's timeline (80 frames of 0.06 s; GIF frame n shows his frame n × 192/70, the last ten hold his final frame). The same four readouts, 'Too small to show on the bar.' and the footer sentence are the series labels, from the same frame.",
    differences: [
      {
        severity: "cosmetic",
        text: "Each ring symbol (a small seven-planet ring with its central mass) is drawn as one dot.",
      },
      {
        severity: "missing-feature",
        text: "The compactness bar is not drawn; its number and 'Too small to show on the bar.' are printed.",
      },
      { severity: "cosmetic", text: "Axes in AU with ticks are added (the GIF has none)." },
      {
        severity: "cosmetic",
        text: "The 'Released from rest · Gravity pulls every ring toward the middle.' panel caption is in the plot's note.",
      },
      {
        severity: "cosmetic",
        text: "A second plot, lattice-release, draws the same frames as spacing and clock lag against years, a panel the GIF does not have.",
      },
    ],
    sources: [
      "assets/sim/lattice-data.js:1 latticeTest.{sites, edges, frames, holdingForceN, magneticSupportRatio}",
      "research-archive/temporal-field-tests/magnetic-lattice/interplanetary-3d/calculate.py:129 generator of that table",
    ],
    plots: ["lattice-release-scene", "lattice-release"],
    status: "live",
  },
  {
    id: "spin-wont-help.gif",
    kind: "gif",
    title: "Spin the Planetary Time Lattice",
    where: gif(368),
    shows:
      "Two panels of the same 12-ring wireframe. 'Held still': a pink arrow on every ring pointing at the middle, text 'Released, it shrinks from 1 AU to 0.041 AU in 3.71 years'. 'Spinning, spun just fast enough for the middle layer': no arrow on the four middle rings, arrows on the eight top and bottom rings pointing toward the middle plane. Footer: arrows show the pull left over on each ring, from the gravity of the other eleven. No numbers on the arrows, no axes, no controls.",
    live: "3D scene in AU of the held-still panel: his 12 sites at 1 AU spacing, his 24 edges, and an arrow on every ring equal to −shapeCoefficient × its site vector (no number printed), with the 'Released, it shrinks…' sentence from his last frame and the GIF's footer as the arrow label.",
    differences: [
      {
        severity: "missing-feature",
        text: "The 'Spinning, spun just fast enough for the middle layer' panel is missing: its leftover pull is computed nowhere in his code or data.",
      },
      {
        severity: "cosmetic",
        text: "Arrow length is a display scale (0.1 AU per G·M/AU²); the GIF's arrows have no stated scale either.",
      },
      { severity: "cosmetic", text: "Each ring symbol is drawn as one dot." },
      { severity: "cosmetic", text: "Axes in AU are added." },
    ],
    sources: [
      "assets/sim/lattice-data.js:1 latticeTest.{sites, edges, shapeCoefficient, frames[192]}",
      "research-archive/temporal-field-tests/magnetic-lattice/interplanetary-3d/calculate.py:149 pull on each site = −shapeCoefficient × site",
    ],
    plots: ["lattice-pull-held-still"],
    status: "live",
    reason:
      "Only the held-still panel is drawn. The spinning panel's leftover pull is stated in his prose but computed nowhere in his code or data, so it was left out.",
  },
  {
    id: "level-7-formation.gif",
    kind: "gif",
    title: "The Time Ring Array",
    where: gif(377),
    shows:
      "Left, 'The whole formation · A bit wider than Mars's orbit': twelve ring symbols on one dashed orbit around an orange central mass, Ring 1 circled and labelled as it goes around. Right inset, 'Inside Ring 1': seven planets on a dashed orbit around their central mass. Readouts: 'Central mass: 1,000 rings, about 0.79 Suns', 'Twelve rings, 1 AU apart', 'Ring around the center 3.01 years', 'Planets around their ring 28.3 hours', '≈932 inner orbits per trip around the center'. Footer: inner orbits slowed down, rings and planets drawn far larger than scale. No axes, no controls.",
    live: "Two 3D scenes. Formation (AU): central mass, twelve rings on a dashed orbit, Ring 1 as a larger dot, one trip per 4.8 s as in the GIF. Ring 1 (10³ km): central mass and seven planets on a dashed orbit, one orbit per 4 s. The same five readouts are the series labels: 3.01 years, 28.3 hours, 1 AU and 1,000 are his page's own text, ≈932 is the ratio of those two periods, 0.79 Suns is his layout's 207,000 planets times his benchmark planet mass.",
    differences: [
      {
        severity: "cosmetic",
        text: "Positions come from fieldLab's Level 7 layout (same twelve rings, same orbit radius, checked in the test), not from the page's private ring().",
      },
      {
        severity: "cosmetic",
        text: "Ring symbols are drawn as dots; Ring 1 is a larger dot instead of a circled, labelled symbol.",
      },
      { severity: "cosmetic", text: "The inset is a separate plot with its own axes." },
      {
        severity: "missing-feature",
        text: "In the formation plot the rings do not show their own planets turning; only the Ring 1 plot does.",
      },
      { severity: "cosmetic", text: "Axes (AU, 10³ km) are added." },
      { severity: "cosmetic", text: "The subtitle 'A bit wider than Mars's orbit' is in the plot title." },
      {
        severity: "value",
        text: "His material: the GIF says only that inner orbits are slowed down, and its seven-fold symmetric frames make the inset's rate ambiguous; the Ring 1 plot plays one inner orbit per 4 s.",
      },
    ],
    sources: [
      "research-archive/temporal-field-tests/orbital-levels/time_machine.html:242 #orbitHierarchyFacts, filled by assets/sim/orbital-levels.js:372 (byte-identical copy beside the page)",
      "assets/sim/orbital-levels.js:47 ring(), :435 the two models (private to its closure)",
      "lab/model.js:174 fieldLab.configuration(6|7, 0), lab/model.js:239 fieldLab.snapshot (positions)",
      "research-archive/temporal-field-tests/magnetic-lattice/simulation-data.js:1 ringExperiment.latticeMassKg (the planet mass the page uses)",
    ],
    plots: ["level-7-formation", "level-7-ring-one"],
    status: "live",
    reason:
      "The page's ring() is private, so positions are drawn from fieldLab's layout of the same formation. Drawn sizes are not from his model.",
  },
  {
    id: "level-7-clocks.gif",
    kind: "gif",
    title: "A year on the Time Ring Array",
    where: gif(392),
    shows:
      "Two analogue clock faces compared at distant noon each day for a year. 'Distant observer · At rest, far outside the formation' stays at 12:00:00 with 'day N on this clock'. 'Clock on the central mass · 207,000 planets' worth of mass below it' falls behind: 12:00:00.00 / 0.0 s behind at day 0, 11:59:20.12 / 39.9 s at day 138, 11:58:40.52 / 79.5 s at day 275, 11:58:14.51 / '1 min 45.5 s behind' after one distant year. Footer: 'It loses 12.0 milliseconds per distant hour, or 1.76 minutes per distant year', then 'Ten years there would leave you about 17.6 minutes younger than everyone far away.' No axes, no controls.",
    live: "2D plot, distant days (0 to 365.25) against seconds behind the distant observer, on the GIF's timeline (frame k at day round(365.25 k / 69), then 'one distant year' held, keeping the day-365 readings as the GIF does). Line: the clock on the central mass at the four-digit rate his page prints (1 − 3.345×10⁻⁶), the rate the GIF's readouts use, with the 207,000 planets, 12.0 ms per hour and 1.76 minutes per year in its label, switching to the 17.6-minutes-per-ten-years sentence after a year. Zero line: the distant observer, 12:00:00 and 'day N on this clock' / 'one distant year'. Marker: the central-mass clock time and the seconds behind ('1 min 45.5 s behind' after a year).",
    differences: [
      {
        severity: "cosmetic",
        text: "The two clock faces are drawn as one lag-against-day line, a zero line for the distant observer and a marker; the readings (12:00:00, the central-mass clock time, the seconds behind, the day) are in the labels.",
      },
      { severity: "cosmetic", text: "Axes are added (days, seconds)." },
      {
        severity: "missing-feature",
        text: "The 'After one distant year' badge is text in the marker label, and the shaded wedge on the dial is not drawn.",
      },
    ],
    sources: [
      "research-archive/temporal-field-tests/orbital-levels/time_machine.html #clockRatio at #level 7, #clockProbe core7, written by clock-compare.js:142 from the lagPerHour of assets/sim/orbital-levels.js:209 reportClock()",
      "assets/sim/orbital-levels.js:162 clockModel(), :178 clockChoices() (private; run unmodified on the page)",
      "lab/model.js:174 fieldLab.configuration(7,0).primaryMass / configuration(6,0).m = 207,000",
      "lab/level8-model.js levelEight.YEAR (365.25 days)",
    ],
    plots: ["level-7-clocks"],
    status: "live",
    reason:
      "The clock faces are drawn as a line, a zero line and a marker. The lag rate is the four-digit ratio his page prints, which reproduces every readout of the GIF; nothing of clockModel() is retyped.",
  },
  {
    id: "nested-zoom.gif",
    kind: "gif",
    title: "From twelve rings back to one magnet",
    where: gif(401),
    shows:
      "A five-step zoom with the breadcrumb Formation › Ring › Planet › Chamber › Magnet. 'The formation · Twelve rings around one central mass': twelve ring symbols on a dashed orbit around a central mass. 'One ring · Seven planets around their own center': seven planets on a dashed orbit around a central mass. 'One planet · 390 sampled sites in two layers': dots in two colours. 'One chamber · Six heavy spheres and four magnets': six spheres, a core magnet, three small magnets on thin guide circles, moving. 'One magnet · Still spinning, exactly like the first step': one cylinder with its axis. Footer: sizes not to scale between steps; the chamber parts use the simulator's own motion. No numbers besides 390, no axes, no controls.",
    live: "Five 3D scenes, one per step: fieldLab's Level 7 layout of the twelve rings with the central mass on a dashed orbit (AU); his inspection scene of one ring, seven planets and the center on a dashed orbit (ring radii); his 390 sampled sites as two series, inner and outer layer (planet radii); his chamber motion, six spheres, core magnet and three outer magnets (m, 5 s cycle); the Core Magnet alone with its spin axis turning (magnet radii).",
    differences: [
      {
        severity: "missing-feature",
        text: "The camera zoom from step to step and the breadcrumb Formation › Ring › Planet › Chamber › Magnet are missing; each step is its own plot.",
      },
      {
        severity: "cosmetic",
        text: "Formation step: positions are fieldLab's Level 7 layout (same counts and orbit), not the page's private model; ring symbols are dots.",
      },
      {
        severity: "missing-feature",
        text: "Chamber step: the thin guide circles of the three outer magnets are not drawn.",
      },
      {
        severity: "cosmetic",
        text: "Planets, spheres and magnets are dots; the magnet step draws the cylinder as its spin axis.",
      },
      { severity: "cosmetic", text: "Axes are added, each in that step's own unit." },
      {
        severity: "cosmetic",
        text: "The ring and planet steps are still; the GIF's camera moves through them.",
      },
    ],
    sources: [
      "lab/model.js:174 fieldLab.configuration(7,0), lab/model.js:239 fieldLab.snapshot (formation positions)",
      "assets/sim/inspection.js:33 latticeInspection.scene(path)",
      "assets/sim/inspection-data.js:1 inspectionData (390 sampled sites)",
      "lab/model.js:43 fieldLab.chamberLocal (the simulator's own chamber motion and the Core Magnet's spin axis)",
    ],
    plots: [
      "nested-zoom-formation",
      "nested-zoom-ring",
      "nested-zoom-planet",
      "nested-zoom-chamber",
      "nested-zoom-magnet",
    ],
    status: "live",
    reason: "One plot per zoom step instead of a camera zoom.",
  },
  {
    id: "black-hole-check.gif",
    kind: "gif",
    title: "Check the central mass for a horizon",
    where: gif(410),
    shows:
      "A log ruler from 1 km to 10^6 km with two markers that take turns being highlighted: 'Schwarzschild radius 2.33 km' and 'Radius in the model 350,000 km', a line between them and 'The modeled radius is about 150,000 times larger.' Subtitle 'Same mass in both comparisons: about 0.79 Suns'. Footer: a radius comparison in the spherical model. No controls.",
    live: "2D plot with the same log radius axis, 1 km to 10^6 km: a stem at his horizon radius for the same mass and a stem at his Level 7 primaryRadius, highlighted in turn on the GIF's two-frame timeline (1.74 s, 2.91 s), a line between them, and the same three readouts and the footer as labels.",
    differences: [
      {
        severity: "value",
        text: "His material: the GIF prints 2.33 km; his horizon formula (levelEight.setup) gives 2.34 km for this mass, as does his page's own 'Central mass compactness' × 350,000 km. The GIF appears to use the rounded 0.79 Suns.",
      },
      {
        severity: "cosmetic",
        text: "A dummy vertical axis is added; the ruler's ticks are the plot's log axis.",
      },
    ],
    sources: [
      "lab/level8-model.js:23 levelEight.setup({mass, spin: 0}).horizon",
      "lab/model.js:174 fieldLab.configuration(7,0).primaryRadius, primaryMass / configuration(6,0).m, with ringExperiment.latticeMassKg",
      "assets/sim/orbital-levels.js:55 compactness() (private; his page prints it as 'Central mass compactness', the same 2.34 km over 350,000 km)",
    ],
    plots: ["black-hole-check"],
    status: "live",
    reason:
      "His code gives 2.34 km where the GIF prints 2.33 km (the GIF appears to use the rounded 0.79 Suns); the value his code gives is shown.",
  },
  {
    id: "swing-cancels.gif",
    kind: "gif",
    title: "How a swing can change the average",
    where: gif(433),
    shows:
      "Four cycles of a clock-rate curve around a '1 s/s' line while its swing size grows once from ±0.00 to ±0.50 and the curve slides sideways; a horizontal 'average' line sinks. Readouts: Swing size, Average clock rate (1.0000 → 0.9957 at ±0.13 → 0.9003 at ±0.50), Lost per hour (0 → 15 → 359 s). Notes: 'The curve uses a toy square-root clock formula. The dial varies its input.' and 'This plot describes one clock formula. It says nothing about a collapse threshold.' 79 frames of 0.08 s, the last held 1.6 s. No numbered axes, no controls.",
    live: "2D plot, time in cycles (0 to 4) against clock rate (0 to 1.5 s/s): his 1 − lag(A cos θ) curve, his 1 − steadyLag(A) as the average line, the 1 s/s line, on the GIF's timeline read from its frames: A = 0.5 × smoothstep(f/48) and a slide of f/18 cycle at frame f (0.08 s each), frame 59 held to the 6.32 s loop. Swing size, average clock rate and lost per hour are the labels; every frame's printed numbers match the GIF's.",
    differences: [
      { severity: "cosmetic", text: "Numbered axes are added (cycles, s/s)." },
      {
        severity: "cosmetic",
        text: "The red note about the toy formula is in the plot's note, not on the plot.",
      },
    ],
    sources: ["lab/emitted-pulse.js:114 steadyLag(A)", "lab/emitted-pulse.js:121 lag(psi)"],
    plots: ["swing-cancels"],
    status: "live",
  },
  {
    id: "exchange-rates.gif",
    kind: "gif",
    title: "From drive power to clock rate",
    where: gif(443),
    shows:
      "A schematic pipeline: 'Power in' box, a 'rate 1' pipe, a 'Stored wave energy' tank, a 'rate 2 gravity' pipe with a padlock, and 'The clock · schematic rate'. The rate-1 pipe widens through three stages, ×1 Bare Temporal Crystal, ×38 Temporal Mantle, ×12,500 Temporal Reflectors, while the tank fills and the clock hands turn. Footer: 'The multipliers compare ideal compact wave models at the same input power.' No axes, no controls.",
    live: "2D plot, one point per model (0 Bare Temporal Crystal, 1 Temporal Mantle, 2 Temporal Reflectors) against clock lag per watt as a multiple of the bare crystal (log): ×1, ×38.5 and ×12,564 from three solves of his analyze(), always all three.",
    differences: [
      {
        severity: "missing-feature",
        text: "Only the three rate-1 multipliers are drawn; the power box, pipes, tank level, padlock, 'rate 2 gravity' and the clock are schematic with no source and are missing.",
      },
      {
        severity: "missing-feature",
        text: "The three stages are shown together as points on a log axis instead of one after another as a widening pipe.",
      },
      {
        severity: "value",
        text: "His material: the GIF prints ×38 and ×12,500 (his toolkit card, lab/toolkit.js:84, also says 12,500×, and ≈40× for the mantle); his analyze() gives ×38.5 and ×12,564, which no single rounding turns into both printed numbers.",
      },
      { severity: "cosmetic", text: "Axes are added." },
      { severity: "cosmetic", text: "The plot is drawn on click after about 50 s of solving." },
    ],
    sources: [
      "lab/stasis-wave.js:309 analyze(crystal, {radial, radius}).lagPerW",
      "lab/designed-structures.js:14 shell and reflector designs",
      "lab/viewer.js:1458 STASIS_ANALYSIS_RADIUS = 46",
    ],
    plots: ["exchange-rates"],
    status: "live",
    reason:
      "Only the three multipliers are his numbers. The pipes, the tank level, the clock and 'rate 2 gravity' are schematic with no source and were left out.",
  },
  {
    id: "held-vs-moving.gif",
    kind: "gif",
    title: "What goes into the lapse equation",
    where: gif(453),
    shows:
      "Two groups of unit bars growing from zero, for a hypothetical scalar field. 'Static radial gradient': energy +, outward +, sideways −, sideways −, sum = 0. 'Uniform oscillation': energy +, push +, push +, push +, sum four bars tall. No numbers, no axes, no controls.",
    sources: ["temporal-mechanics.html:151 Rule 5 identities (closed form in the paper)"],
    plots: [],
    status: "illustration-only",
    reason:
      "The bars are the paper's closed-form identities in units of the energy density; no function or data file of his returns those components, so there is nothing to compute and the GIF stays the visual.",
  },
  {
    id: "new-base-time-chamber.gif",
    kind: "gif",
    title: "A Time Chamber with two ways to breathe",
    where: gif(465),
    shows:
      "Two flat sketches of one Time Chamber (core, six spheres on spring-like spokes, three small magnets). Left, 'Staggered by a third of a cycle': the three pairs move out of step, 'First symmetric harmonic cancels'. Right, 'All three pairs breathe in step': all six move together and concentric rings pulse outward, 'First symmetric harmonic adds'. Footer: '50 MHz, ±0.25 m at 1.75 m, peak 0.26c. Rings illustrate the assumed outgoing mode.' No axes, no controls.",
    live: "Two 3D scenes in metres, one per panel, from his chamberLocal at s = 5: 'traveling' (staggered) and 'sync' (in step). Each draws the six spheres on dashed spokes, the core magnet and the three outer magnets, one breath per 5 s, with '±0.25 m at 1.75 m' in the sphere label taken from the motion itself.",
    differences: [
      {
        severity: "cosmetic",
        text: "The chamber is drawn in 3D and also turns as a whole, as his function moves it; the GIF's sketch is flat and does not turn.",
      },
      {
        severity: "missing-feature",
        text: "The outgoing rings of the in-step panel are not drawn (the GIF says they illustrate an assumed mode).",
      },
      {
        severity: "missing-feature",
        text: "'50 MHz' and 'peak 0.26c' are not printed: they are text in his toolkit card (lab/toolkit.js:25), not outputs of chamberLocal.",
      },
      {
        severity: "cosmetic",
        text: "'First symmetric harmonic cancels / adds' is in each plot's title as his caption.",
      },
      {
        severity: "cosmetic",
        text: "Spokes are straight dashed lines, not springs; spheres and magnets are dots.",
      },
      { severity: "cosmetic", text: "The two panels are two plots, each with added axes in metres." },
    ],
    sources: ["lab/model.js:37 radialPhases", "lab/model.js:43 fieldLab.chamberLocal(t, s, pattern)"],
    plots: ["base-chamber-staggered", "base-chamber-in-step"],
    status: "live",
    reason:
      "The outgoing rings are drawn in the GIF, not computed, and were left out. The footer's '50 MHz, peak 0.26c' is text in his toolkit, not an output of chamberLocal, so it is not printed.",
  },
  {
    id: "hyper-time-cube.gif",
    kind: "gif",
    title: "The Hyper Time Cube",
    where: gif(485),
    shows:
      "The camera turns around an icosahedron wireframe (30 edges) with a small chamber glyph, a core and six dots, on each of the 12 corners. Readouts: 'Assembled geometry', '7.00 m to each chamber center', '7.36 m between neighboring centers', 'About 18.6 m across'. Footer: the camera turns; the chambers and their internal parts stay fixed. No axes, no controls.",
    live: "3D scene in metres from his chamberBeam.frame with stationary: true at 7 m: the 12 chamber centers, the 30 edges between nearest centers, and in each chamber the six spheres and the core magnet. The three readouts are labels.",
    differences: [
      {
        severity: "cosmetic",
        text: "Added control: radiusM (4.826 to 10 m, an argument of his frame; the default 7 m reproduces the GIF).",
      },
      {
        severity: "missing-feature",
        text: "The camera does not turn on its own (the plot is still; the viewer can turn it).",
      },
      { severity: "cosmetic", text: "Axes in metres are added." },
    ],
    sources: [
      "lab/chamber-beam.js:5 chamberBeam.directions",
      "lab/chamber-beam.js:24 chamberBeam.frame(lab, study, selection, time)",
      "lab/model.js:36 envelope (through fieldLab.configuration(1,0).envelope)",
    ],
    plots: ["hyper-time-cube-geometry"],
    status: "live",
  },
  {
    id: "hyper-time-cube-emitter.gif",
    kind: "gif",
    title: "One Temporal Emitter: two radial motions",
    where: gif(502),
    shows:
      "The icosahedron of 12 chamber glyphs: all twelve slide out and in along short radial guide lines while the six dots in each breathe; a ghost circle marks each resting position. An inset shows one chamber sliding past its ghost outline. Text: 'Two radial motions', 'All 12 chambers slide in sync.', 'The six spheres also breathe.', 'All 12 sliding outward / inward', 'Ghost outline marks the resting position.' Footer: the strokes are enlarged; one schematic cycle for both motions. No numbers, no axes, no controls.",
    live: "3D scene in metres from his chamberBeam.frame at 7 m with cornerStroke 0.25 m and the 0.2 Hz reading, one cycle of slide and breath per 4.8 s GIF loop: the 12 moving centers, the edges between them, a dashed radial guide line per chamber (± cornerStroke), ghost points at the resting positions, and each chamber's six spheres and core magnet. The label says 'All 12 sliding outward / inward' and 'Ghost outline marks the resting position.'",
    differences: [
      {
        severity: "value",
        text: "His material: the GIF enlarges the strokes by an unstated factor (its footer says so); the plot draws his true 0.25 m.",
      },
      {
        severity: "missing-feature",
        text: "The inset of one chamber sliding past its ghost outline is not drawn.",
      },
      { severity: "cosmetic", text: "Ghosts are points, not outlines." },
      {
        severity: "value",
        text: "His material: chamberBeam.frame always pitches the whole cube (±0.16 rad at 0.1 Hz) unless stationary, which also stops the slide; the GIF's cube does not pitch.",
      },
      {
        severity: "cosmetic",
        text: "Added control: cornerStroke (0 to 0.25 m, an argument of his frame; the default 0.25 m is his Level 15 value).",
      },
      { severity: "cosmetic", text: "Axes in metres are added." },
    ],
    sources: [
      "lab/chamber-beam.js:34 cornerStroke slide in chamberBeam.frame",
      "lab/clock-rate-experiments.js:206 the Level 15 selection {pattern:'sync', radiusM: 7, cornerStroke: .25}",
    ],
    plots: ["hyper-time-cube-emitter"],
    status: "live",
    reason:
      "Strokes are drawn at his true 0.25 m (the GIF enlarges them). The inset of one chamber is not drawn separately.",
  },
  {
    id: "one-temporal-emitter.gif",
    kind: "gif",
    title: "One Temporal Emitter fires",
    where: gif(507),
    shows:
      "Left: a cut through one emitter's pulse, blue and gold rings (positive and negative parts) spreading as a four-cycle band from a white dot, 'Emitter at center'. Right, 'What the source does · Four cycles, then silence.': a trace drawn as time passes, then flat, with the readout 'N ns after firing' running from 0.0 to 180.0 ns. No axes, no scale, no controls.",
    live: "Two 2D plots on the GIF's clock (63 frames, 180/62 ns apart, 0 to 180 ns, the last held to the 5.29 s loop). Cut: heatmap of his wave ψ times r on z = 0 over ±55 m with the emitter point, labelled with the ns after firing. Trace: his wave 0.5 m from the source against time after firing on the GIF's 0 to 87 ns span, drawn up to the current time and stopping at his pulseWidth (four cycles, then silence), labelled with the ns after firing.",
    differences: [
      {
        severity: "cosmetic",
        text: "The cut's colour is ψ × r (labelled) so the 1/r falloff does not hide the outer rings; the GIF's ring brightness has no stated scale.",
      },
      {
        severity: "cosmetic",
        text: "Axes are added: x and y in metres on the cut; ns and ψ on the trace. The GIF has none.",
      },
      {
        severity: "cosmetic",
        text: "The trace is his wave 0.5 m from the emitter with the travel time taken off: the source's four cycles, scaled by his 1/r at 0.5 m.",
      },
      {
        severity: "cosmetic",
        text: "Added control on both plots: frequency (his 25, 50, 100 MHz options; the default 50 MHz reproduces the GIF).",
      },
      {
        severity: "cosmetic",
        text: "The 'N ns after firing' readout is printed on both plots; the GIF prints it once.",
      },
    ],
    sources: ["lab/emitted-pulse.js:43 emittedPulse.model", "lab/emitted-pulse.js:67 at(p).sample(t)"],
    plots: ["one-emitter-pulse-cut", "one-emitter-source-trace"],
    status: "live",
  },
];
