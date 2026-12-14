// Group tka: the toolkit (time_machine.html) levels 1-11 and its shared viewer, redrawn from the
// lab libraries only. lab/viewer.js and lab/clock-rate-experiments.js drive the page's DOM and are
// not loaded here, so every number below comes from the globals they call (fieldLab, labReadings,
// temporalSources, clockDesigns, levelEight, temporalResearch, clockRateSweepData) with the
// arguments the viewer passes. Readouts the viewer computes with math typed inline are left out and
// named in each Visual's `reason`.

import type { Series } from "@/plot/contract";
import {
  type Any,
  detailed,
  grid,
  type LabGetter,
  lin,
  memo,
  memoLast,
  type PlotDef,
  RESOLUTION,
} from "../plot-def";
import { type Magnet, magnetSeries } from "./magnet";
import type { Difference, Visual } from "./types";

const TM = "time_machine.html";
const VIEWER = "lab/viewer.js";
const READINGS = "lab/lab-readings.js";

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
const xy = (kind: "line" | "points", label: string, x: number[], y: number[], extra: Partial<Series> = {}) =>
  ({ kind, label, x, y, ...extra }) as Series;

/** His option labels, in order, for a choice param whose value is the option's index. */
const opts = (...labels: string[]) => labels.map((label, value) => ({ value, label }));
const pick = <T>(list: readonly T[], i: number): T =>
  list[Math.max(0, Math.min(list.length - 1, Math.round(i)))] as T;
const sig = (v: number, n = 4) =>
  Number(v.toPrecision(n)).toLocaleString("en-US", { maximumSignificantDigits: n });

/** Seconds per hour in the units his lag() picks (viewer.js:26). Formatting only. */
export function lagText(sPerHour: number | null | undefined): string {
  if (sPerHour === null || sPerHour === undefined || Number.isNaN(sPerHour)) return "—";
  if (sPerHour === 0) return "0 s/h";
  const units: [number, string][] = [
    [1, "s"],
    [1e-3, "ms"],
    [1e-6, "µs"],
    [1e-9, "ns"],
    [1e-12, "ps"],
    [1e-15, "fs"],
    [1e-18, "as"],
  ];
  for (const [scale, name] of units)
    if (Math.abs(sPerHour) >= scale) return `${sig(sPerHour / scale)} ${name}/h`;
  return `${sPerHour.toExponential(2)} s/h`;
}
function distText(m: number): string {
  const PC = 3.085677581491367e16;
  const AU = 1.495978707e11;
  if (m >= 1e3 * PC) return `${sig(m / (1e3 * PC))} kpc`;
  if (m >= PC) return `${sig(m / PC)} pc`;
  if (m >= 0.05 * AU) return `${sig(m / AU)} AU`;
  if (m >= 1e3) return `${sig(m / 1000)} km`;
  return `${sig(m)} m`;
}
function timeText(s: number): string {
  if (s >= 31557600) return `${sig(s / 31557600)} yr`;
  if (s >= 86400) return `${sig(s / 86400)} days`;
  if (s >= 3600) return `${sig(s / 3600)} h`;
  if (s >= 60) return `${sig(s / 60)} min`;
  return `${sig(s)} s`;
}

// --- His controls (time_machine.html:37-91) ----------------------------------------------------
/** Option text of select#level, 1..11 (time_machine.html:37-40). */
export const LEVEL_TITLES = [
  "",
  "1 · Single chamber",
  "2 · Eight-chamber cube",
  "3 · Diamond network of cubes",
  "4 · Planet lattice",
  "5 · Orbiting binary",
  "6 · Seven-planet ring",
  "7 · Twelve-ring formation",
  "8 · Galactic formation",
  "9 · Einstein cluster of cubes",
  "10 · Held well + ring stack",
  "11 · Held well + stability shell",
];
const SOURCES = ["all", "magnets", "spheres"] as const;
const LAYOUTS = ["diamond/flipped", "diamond/in step", "research/flipped"] as const;
const NETWORK_SIZES = [38, 56, 116] as const;
/** Default radius of the Level 8 hollow galaxy in parsecs (viewer.js:95). */
const GALAXY_PC = 2639.728456;
/** One loop of his play button: phase += dt / 9500 ms (viewer.js:2667). */
const LOOP = 9.5;

interface Controls {
  hyper: boolean;
  level: number;
  beta: number;
  source: string;
  original: boolean;
  charge: boolean;
  layout: string;
  networkSize: number;
  pulse: number;
  inner: string;
  primary: string;
  design: string;
  einsteinUnit: number;
  einsteinSize: number;
  hold: string;
  size: number;
  layers: number;
  step: number;
  turn: number;
  family: string;
  frame: string;
}
/** Slider values → his control values, each with his default. */
function controls(p: Any): Controls {
  return {
    level: Math.round(p.level ?? 1),
    beta: p.beta ?? 0,
    source: pick(SOURCES, p.source ?? 0),
    original: (p.original ?? 0) >= 0.5,
    charge: Boolean(p.charge),
    hyper: Boolean(p.hyper),
    layout: pick(LAYOUTS, p.layout ?? 0),
    networkSize: pick(NETWORK_SIZES, p.networkSize ?? 1),
    pulse: p.pulse ?? 0,
    inner: pick(["baseline", "alternate"], p.inner ?? 0),
    primary: pick(["compact", "baseline"], p.primary ?? 0),
    design: pick(["cluster", "kerr"], p.design ?? 0),
    einsteinUnit: Math.round(p.einsteinUnit ?? 2),
    einsteinSize: p.einsteinSize ?? 10,
    hold: pick(["limit", "half"], p.hold ?? 0),
    size: p.size ?? 1,
    layers: Math.max(1, Math.min(40, Math.round(p.layers ?? 10))),
    step: p.step ?? 0.3,
    turn: p.turn ?? 0,
    family: pick(["riding", "held"], p.family ?? 0),
    frame: pick(["cavity", "ball"], p.frame ?? 0),
  };
}

const libs = (get: LabGetter) => ({
  L: get<Any>("fieldLab"),
  R: get<Any>("labReadings"),
  T: get<Any>("temporalSources"),
  D: get<Any>("clockDesigns"),
  E: get<Any>("levelEight"),
});

/** clockDesigns.alternatives with the viewer's arguments (alternateLayouts, viewer.js:98-107). */
function alternates(get: LabGetter, beta: number, source: string, compact: boolean): Any[] {
  return memo(get, `tka-alt-${beta}-${source}-${compact}`, () => {
    const { L, D } = libs(get);
    const planet = L.configuration(4, beta, false, source);
    const planetLoss = L.gravity(planet, null, 0.82 * planet.extent, 0, 0);
    return D.alternatives(beta, 0.03, planetLoss, compact, source);
  });
}

/**
 * The viewer's configuration(level, β, source) (viewer.js:120-131) through the same library calls.
 * Levels 3 and 4 read fieldLab.network, which #network-layout, #network-size and #planet-pulse set
 * through fieldLab.setNetwork (viewer.js:2818): it is set, read and put back here so no other plot
 * sees the change.
 */
function config(get: LabGetter, c: Controls): Any {
  return memo(get, `tka-cfg-${JSON.stringify(c)}`, () => {
    const { L, R, D } = libs(get);
    const { level, beta, source } = c;
    if (level >= 10)
      return R.stackWell({
        hold: c.hold,
        size: c.size,
        layers: c.layers,
        step: c.step,
        family: c.family,
        frame: c.frame,
        turn: c.turn,
        layout: level === 10 ? "coaxial" : "shell",
      });
    if (level === 9) return R.einstein({ size: c.einsteinSize, unit: c.einsteinUnit });
    if (level === 8)
      return R.galaxy(c.design, { suns: 1e12, hole: 0.01, radius: D.PC * GALAXY_PC, unit: 7 }, beta, source);
    if (level >= 6 && c.inner === "alternate") {
      const design = alternates(get, beta, source, c.primary === "compact")[level - 6];
      return { ...design.alternate, coreCenterLoss: design.center };
    }
    if (level === 3 || level === 4) {
      const before = { ...L.network };
      const [layout, mode] = c.layout.split("/");
      L.setNetwork({ layout, mode, size: c.networkSize, pulse: c.pulse });
      try {
        return L.configuration(level, beta, false, source);
      } finally {
        L.setNetwork(before);
      }
    }
    // Level 15 part 1 (the four base-chamber toolkit cards): his clone at viewer.js:123
    // Hyper Time Cube: twelve of those chambers on an icosahedron, all breathing in step (model.js hyper)
    if (level === 1 && c.charge)
      return { ...L.configuration(1, beta, false, source, Boolean(c.hyper)), pattern: "sync" };
    return L.configuration(level, beta, c.original && level === 1, source);
  });
}

interface Stage {
  cfg: Any;
  spin: number;
  period: number;
  time: number;
  scene: Any;
  bodies: Any[];
  sets: Any[];
  side: number;
}
/** readState + frameState (viewer.js:148-166, 624-640) at the play clock `t` or at a set phase. */
function stage(get: LabGetter, c: Controls, t: number, tesla = 1, phase = (t / LOOP) % 1): Stage {
  const { L, R, T } = libs(get);
  const cfg = config(get, c);
  const spin: number = T.defaultSpin(cfg);
  const period: number = cfg.kind === "chamber" ? Math.min(cfg.period, 4 / spin) : cfg.period;
  const time = phase * (period || 0);
  const scene = R.frame(cfg, time);
  const bodies: Any[] =
    cfg.kind === "chamber" && cfg.beta > 0
      ? L.snapshot(cfg, (time / cfg.period) % 1, true).bodies
      : scene.bodies;
  // The magnetic term of a planet lattice or a cluster does not change in time (checked in the
  // test) and costs 17-50 ms to build, so it is built once; a breathing planet is rebuilt on 24
  // steps of the loop.
  const k = Math.round(phase * 24) % 24;
  const sets: Any[] =
    cfg.kind === "shell" || cfg.kind === "cluster"
      ? memo(get, `tka-sets-${JSON.stringify(c)}-${tesla}-${cfg.pulse ? k : 0}`, () => {
          const at = cfg.pulse ? (k / 24) * period : 0;
          return R.sources(cfg, at, spin, tesla, R.frame(cfg, at), true);
        })
      : R.sources(cfg, time, spin, tesla, scene, cfg.kind !== "chamber");
  const side: number = cfg.viewExtent || 1.06 * Math.max(cfg.extent, Math.min(1.35 * cfg.extent, cfg.near));
  return { cfg, spin, period, time, scene, bodies, sets, side };
}

/** His farRadius (viewer.js:79): where the distant probe sits for a distance in light-days. */
const farRadius = (get: LabGetter, cfg: Any, near: number, days: number): number =>
  get<(c: Any, n: number, d: number) => number>("his:farRadius")(cfg, near, days);
/** His nearRadius (viewer.js:76) with his #near slider at `slider`. */
const nearRadius = (get: LabGetter, cfg: Any, slider: number): number =>
  memo(get, `tka-near-${slider}`, () =>
    get<(v: Any) => (c: Any) => number>("his:nearRadius|numeric")({
      numeric: (_id: string, fallback: number) => (Number.isFinite(slider) ? slider : fallback),
    }),
  )(cfg);

/**
 * His three clocks over the window, as setup() samples them (viewer.js:259), and the card headline
 * at time `time` as renderClocks builds it (viewer.js:483-486) from his deviation() and join().
 */
function hisClocks(get: LabGetter, c: Controls, s: Stage, near: number, far: number, tesla: number) {
  const data: Any = memo(get, `tka-sampled-${JSON.stringify(c)}-${near}-${far}-${tesla}`, () =>
    get<(...a: Any[]) => Any>("his:sampled")(
      s.cfg,
      near,
      far,
      0,
      "surface",
      tesla,
      s.cfg.kind === "chamber" && s.cfg.level === 3 ? 40 : 160,
      s.spin,
      s.period,
    ),
  );
  const deviation = get<(v: Any) => (ch: Any, t: number) => number>("his:deviation|viewState|phase")({
    viewState: { period: s.period },
    phase: 0,
  });
  const join = libs(get).E.join as (a: number, b: number) => number;
  const now = (key: string): number | null => {
    const ch = data[key];
    const { gravity, magnetic, overlap, motion } = ch;
    const g = gravity.mean === null ? null : gravity.mean + deviation(gravity, s.time);
    const em = (magnetic.mean ?? ch.magneticMean ?? 0) + deviation(magnetic, s.time);
    const ov = (overlap.mean ?? ch.overlapMean ?? 0) + deviation(overlap, s.time);
    return g === null ? null : join(join(g, em + ov), motion);
  };
  return { data, now };
}

/** The three probe positions he marks (paintProbes, viewer.js:981-986). */
function probePoints(get: LabGetter, s: Stage, near: number, far: number): Record<string, P3> {
  const { cfg } = s;
  if (cfg.level >= 8)
    return {
      core: cfg.kind === "kerr" ? s.scene.centers[0] : [0, 0, 0],
      near: [near, 0, 0],
      far: [far, 0, 0],
    };
  return libs(get).L.samplePoints(cfg, cfg.period ? (s.time / cfg.period) % 1 : 0, near, far, 0, "surface");
}
const circle = (r: number, a: P3, b: P3, n = 72): P3[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const c = Math.cos((2 * Math.PI * i) / n);
    const d = Math.sin((2 * Math.PI * i) / n);
    return [0, 1, 2].map((k) => r * (c * (a[k] ?? 0) + d * (b[k] ?? 0)));
  });
/** Three great circles in one stroke: (a,b), (a,c), a quarter of (a,b) again, then (b,c). */
const threeCircles = (r: number, a: P3 = [1, 0, 0], b: P3 = [0, 1, 0], c: P3 = [0, 0, 1]): P3[] => [
  ...circle(r, a, b),
  ...circle(r, a, c),
  ...circle(r, a, b).slice(0, 19),
  ...circle(r, b, c),
];

const BODY_TITLES: Record<string, string> = {
  body: "heavy spheres",
  core: "central magnets",
  magnet: "orbiting electromagnets",
  planet: "planet lattices",
  ring: "Level 6 rings",
  module: "orbiting units",
};
const BODY_SIZE: Record<string, number> = { body: 7, core: 5, magnet: 3.5, planet: 8, ring: 6, module: 4 };

/** His rider readout for a charged sphere (riderMotion, Level 15 part 1; setup, viewer.js:268-271). */
function chargeRider(get: LabGetter, c: Controls): string {
  if (!c.charge) return "";
  const r = memo(get, "tka-rider-charge", () =>
    get<(v: Any) => (m: boolean) => Any>("his:riderMotion|chargePartLevel")({ chargePartLevel: () => true })(
      false,
    ),
  );
  const { L } = libs(get);
  const lag = get<(v: number) => string>("his:lag");
  const rounded = get<(v: number) => string>("his:rounded");
  return ` · Clock riding a charged sphere · ${lag(3600 * (c.beta ? L.deficit(c.beta) : r.loss))} · breathing ±0.25 m at 50 MHz, mean speed ${rounded(r.speed / L.C)}c, peak ${rounded(r.peak / L.C)}c`;
}
/**
 * What makes the new base chamber new, drawn by his own paintChargeChamber (viewer.js, run unmodified on
 * a recording display list): a coil from each chamber's Core Magnet to each of its spheres, and two round
 * wave rings leaving the assembly. His sphere glow (a canvas-only halo whose strength is the breathing
 * speed |sin 2πφ|) is drawn as a gold halo on each sphere.
 */
function chargeSeries(get: LabGetter, s: Stage): Series[] {
  const paint = memo(get, "tka-paint-charge", () =>
    get<(list: Any, f: Any) => void>("his:paintChargeChamber"),
  );
  const { cfg, side } = s;
  const phase = cfg.period ? (s.time / cfg.period) % 1 : 0;
  const coils: Drawn["segs"] = [];
  const rings: Drawn["segs"] = [];
  paint(
    {
      seg: (a: P3, b: P3, rgb: number[]) => (rgb[0] === 145 ? coils : rings).push({ a, b, v: 0 }),
      custom: () => {},
    },
    { bodies: { bodies: s.bodies }, project: (q: P3) => q, side, gravityPhase: phase },
  );
  const speed = Math.abs(Math.sin(2 * Math.PI * phase));
  const out: Series[] = [];
  const u = (q: P3): P3 => [(q[0] ?? 0) / side, (q[1] ?? 0) / side, (q[2] ?? 0) / side];
  const strokes = (label: string, segs: Drawn["segs"], color: string, width: number) =>
    path(
      label,
      segs.flatMap((q) => [u(q.a), u(q.b), [Number.NaN, Number.NaN, Number.NaN] as P3]),
      { color, width } as Partial<Series>,
    );
  if (coils.length)
    out.push(strokes("Coils: the Core Magnet's spring to each sphere", coils, "#91dcff", 1.3));
  if (rings.length)
    out.push(strokes("Temporal waves leaving the assembly (one ring per breath)", rings, "#78c8ff", 1.4));
  const spheres = s.bodies.filter((b) => b.type === "body");
  if (speed > 0.05 && spheres.length)
    out.push(
      pts(
        `Spheres glowing at speed (${Math.round(speed * 100)}% of their 0.26c peak)`,
        spheres.map((b) => u(b.p)),
        (spheres.length > 12 ? 0.45 : 1) * (7 + 9 * speed),
        { color: "#ffd18c", opacity: 0.45 * speed } as Partial<Series>,
      ),
    );
  return out;
}
/** The 3D stage of one level: bodies, guides and the two probes inside the view (renderMap). */
function sceneSeries(get: LabGetter, p: Any, t: number): Series[] {
  // his well view draws the bodies at the well's depth; the surface alone keeps the depth honest
  if (pick(FIELD_STYLES, p.style ?? 0) === "well") return styledField(get, p, t);
  const { L, E } = libs(get);
  const c = controls(p);
  const s = stage(get, c, t, p.tesla ?? 1);
  const { cfg, side, scene } = s;
  const u = (p: P3): P3 => [(p[0] ?? 0) / side, (p[1] ?? 0) / side, (p[2] ?? 0) / side];
  const out: Series[] = [];
  const guide = (label: string, P: P3[]) => out.push(path(label, P.map(u), { dashed: true }));

  if (cfg.kind === "chamber" && cfg.level === 1 && !c.hyper) {
    const Q = L.chamberFrame(((s.time / cfg.period) % 1) * cfg.period, cfg.scale);
    guide(
      `Clearance envelope, radius ${distText(cfg.envelope)}`,
      threeCircles(cfg.envelope, Q([1, 0, 0]), Q([0, 1, 0]), Q([0, 0, 1])),
    );
  }
  if (cfg.kind === "shell") {
    guide(`Planet surface, radius ${distText(cfg.extent)}`, threeCircles(cfg.extent));
    guide(
      `Inner cavity wall, radius ${distText(cfg.bands[0][0])} · lattice scale now ×${scene.scale.toFixed(4)}`,
      threeCircles(cfg.bands[0][0]),
    );
  }
  if (cfg.kind === "ring") guide(`Orbit, radius ${distText(cfg.r)}`, circle(cfg.r, [1, 0, 0], [0, 1, 0]));
  if (cfg.level >= 10) {
    const m = cfg.model;
    guide(`Cavity wall, radius ${distText(m.inner)}`, threeCircles(m.inner));
    if (!cfg.viewExtent) guide(`Held ball edge, radius ${distText(m.ball)}`, threeCircles(m.ball));
    if (m.size > 1 && !cfg.viewExtent) guide(`Mantle edge, radius ${distText(m.R)}`, threeCircles(m.R));
    for (const sign of [1, -1]) {
      const tracks: Any[] = scene.tracks.filter((k: Any) => k.sign === sign);
      const P = tracks.flatMap((k) =>
        lin(0, 2 * Math.PI, 49)
          .slice(0, -1)
          .map((a) => u(k.point(a))),
      );
      out.push(
        pts(`${tracks.length} rings turning ${sign > 0 ? "one way" : "the other way"} (drawn radii)`, P, 1),
      );
    }
  } else if (cfg.kind === "cluster") {
    const tracks: Any[] = scene.tracks;
    const P = tracks.flatMap((k) =>
      lin(0, 2 * Math.PI, 65)
        .slice(0, -1)
        .map((a) => u(k.point(a))),
    );
    out.push(pts(`${tracks.length} tracer orbits`, P, 1));
  }
  if (cfg.kind === "kerr") {
    const orbits = memo(get, `tka-kerr-orbits-${c.beta}-${c.source}`, () =>
      lin(0, cfg.period, 73).flatMap((time) => E.centers(cfg.model, time) as P3[]),
    );
    out.push(pts("Twelve inclined test orbits (one period)", orbits.map(u), 1));
    guide(`Horizon, radius ${distText(cfg.model.horizon)}`, circle(cfg.model.horizon, [1, 0, 0], [0, 1, 0]));
  }

  const types = [...new Set(s.bodies.map((b) => b.type as string))];
  // A chamber's core and magnets are his cylinders (his viewer: radius 0.01 s and 0.02 s long along the
  // body's axis, at least a sliver wide on screen), the same striped magnets as the explainer's steps, while
  // there are few enough to see (one chamber, one Hyper Time Cube); beyond that, dots like his far view.
  const magnets: Magnet[] = [];
  types.forEach((type, i) => {
    const list = s.bodies.filter((b) => b.type === type);
    const small = list.length > 1000 ? 0.25 : list.length > 100 ? 0.45 : 1;
    const name = type === "core" && cfg.kind === "ring" ? "central mass" : (BODY_TITLES[type] ?? type);
    const scale =
      i === 0 ? ` · 1 unit = ${distText(side)} · loop = ${timeText(s.period)}${chargeRider(get, c)}` : "";
    const lit = c.charge && pick(["", "core", "magnet", "body"], p.light ?? 0) === type;
    const label = `${list.length} ${name}${lit ? " (lit)" : ""}${scale}`;
    if ((type === "core" || type === "magnet") && list.length <= 64 && list.every((b) => b.axis)) {
      const size = Math.max((0.01 * (cfg.scale ?? 1)) / side, 0.012) * (lit ? 1.6 : 1);
      for (const b of list)
        magnets.push({
          label,
          p: u(b.p),
          n: b.axis,
          r: size,
          half: size,
          color: type === "core" ? "#f18b91" : "#62c6f3",
        });
      return;
    }
    out.push(
      pts(
        `${list.length} ${name}${lit ? " (lit)" : ""}${scale}`,
        list.map((b) => u(b.p)),
        (BODY_SIZE[type] ?? 4) * small * (lit ? 1.6 : 1),
      ),
    );
  });

  // the stripes turn at a display rate (once per 2.4 s), as in the explainer steps
  if (magnets.length) out.push(...magnetSeries(magnets, t / 2.4));
  if (c.charge) out.push(...chargeSeries(get, s));

  const near = nearRadius(get, cfg, p.near ?? 0);
  const far = farRadius(get, cfg, near, p.distance ?? 1);
  const P = probePoints(get, s, near, far);
  const tesla = p.tesla ?? 1;
  const clocks = hisClocks(get, c, s, near, far, tesla);
  const lag = (v: number | null | undefined) =>
    get<(v: number | null) => string>("his:lag")(v === null || v === undefined ? null : 3600 * v);
  const held = cfg.mode === "stack" && cfg.family === "held";
  const coreName = held
    ? `Held cavity · ${get<(v: number) => string>("his:fractionText")(cfg.model.atCenter)}`
    : cfg.kind === "cluster"
      ? "Held at the cavity center"
      : cfg.kind === "kerr"
        ? "Clock on the orbiting Level 7 core"
        : L.clockLabels(cfg, "surface");
  out.push(
    pts(`${coreName}: ${lag(clocks.now("core"))}`, [u(P.core as P3)], 4, { sym: "Lam" }),
    pts(
      `Nearby held clock at ${distText(near)}: ${lag(clocks.now("near"))} · Distant held clock at ${distText(far)}: ${lag(clocks.now("far"))}`,
      [u(P.near as P3)],
      4,
      { sym: "Lam" },
    ),
  );
  // his “Highest time dilation” marker (paintProbes, viewer.js:990): the level's peak clock site
  if (!held) {
    const peak = memo(get, `tka-peak-${JSON.stringify(c)}-${tesla}`, () =>
      libs(get).R.peak(cfg, tesla, s.spin, false, hostsFor(get, c)),
    );
    const at = peak ? (libs(get).R.peakPosition(peak, cfg, s.time) as P3 | null) : null;
    if (at)
      out.push(
        pts(
          `${cfg.mode === "stack" ? `Ring rider · ${get<(v: number) => string>("his:fractionText")(cfg.model.riderLoss)}` : "Highest time dilation"}: ${peak.name}, ${lag(peak.loss)}`,
          [u(at)],
          5,
        ),
      );
  }
  // his default view: the warped lattice of the temporal field (paintLattice with field 'both');
  // Style and Layer pick any of his other views
  out.push(...styledField(get, p, t));
  return out;
}

const unitBox = () => {
  const a = (label: string) => ({ label: `${label} ÷ view half-width`, range: [-1, 1] as [number, number] });
  return { x: a("x"), y: a("y"), z: a("z") };
};
// His private functions the scene reads (probe radii, clock cards, peak marker, lattice, charge rider).
const SCENE_HIS = [
  "nearRadius|numeric",
  "farRadius",
  "sampled",
  "deviation|viewState|phase",
  "fractionText",
  "paintLattice|field|element",
  "riderMotion|chargePartLevel",
  "lag",
  "rounded",
];
const SCENE_NOTE =
  "Positions are his, divided by the viewer's half-width for that level (the first body label gives the unit in metres) so one box fits every level. Dot sizes are not to scale. One loop is his 9.5 s play loop over the window in the label; levels 1-3 show the first 2 s of the 5 s breathing cycle, as his viewer does. Probe readings are labReadings.layers(...).total at his probe points at this instant (levels 8-11: labReadings.levelEightProbes).";
const STYLE_NOTE =
  "Style and Layer pick the field drawn around the formation (his field buttons and views). Warped lattice, contour slices and the well are his own paintLattice, paintSlices and paintWell; the well's surface is his height function, sampled on a finer grid with Resolution. Vector field: at each node his lattice pull (0.6·cell·tanh(5|∇|)/|∇| along the gradient of his normalized field), or for the magnetic layer the direction of his summed source field B with length shaded by log |B| as his field lines are. Field lines: classical RK4 through his B (magnetic layer) or along the gradient of his normalized field, which is sampled with his sampledField on his lattice's 9³ nodes (×Resolution) over his lattice span and read between samples by trilinear interpolation; that interpolation and the denser sampling are plotting refinements, not his math.";
const SCENE_CALLS =
  "labReadings.frame(cfg, phase·period).bodies/.tracks; fieldLab.samplePoints(cfg, phase, nearRadius(near), farRadius(distance), 0, 'surface'); labReadings.layers(cfg, scene, labReadings.sources(cfg, t, temporalSources.defaultSpin(cfg), tesla, scene, cfg.kind!=='chamber'), point).total";

const levelParam = (min = 1, max = 11, value = min) => ({
  id: "level",
  label: "level (his #level)",
  min,
  max,
  step: 1,
  value,
  options: LEVEL_TITLES.slice(min, max + 1).map((label, i) => ({ value: min + i, label })),
});
const betaParam = {
  id: "beta",
  sym: "beta",
  label: "chamber speed β (his #speed ÷ 100)",
  min: 0,
  max: 0.75,
  step: 0.001,
  value: 0,
};
const sourceParam = {
  id: "source",
  label: "apply speed to: source",
  min: 0,
  max: 2,
  step: 1,
  value: 0,
  options: opts("Heavy spheres and orbiting magnets", "Orbiting magnets only", "Heavy spheres only"),
};
const teslaParam = {
  id: "tesla",
  label: "magnet pole field tesla (T)",
  min: 0,
  max: 10,
  step: 0.1,
  value: 1,
};
const nearParam = {
  id: "near",
  label: "nearby probe radius (his #near slider, 0–100)",
  min: 0,
  max: 100,
  step: 1,
  value: 0,
};
const familyParam = {
  id: "family",
  label: "levels 10-11: map clocks family (his #stack-family)",
  min: 0,
  max: 1,
  step: 1,
  value: 0,
  options: [
    { value: 0, label: "Riding the rings" },
    { value: 1, label: "Held still" },
  ],
};
const distanceParam = {
  id: "distance",
  label: "far probe in light-days (his #distance)",
  min: 1e-9,
  max: 36525000000,
  step: 1e-9,
  value: 1,
};

/** His field layers (the data-field buttons, time_machine.html:216-220), each its own plot set. */
const FIELD_LAYERS = [
  {
    key: "gravity",
    slug: "gravity",
    title: "Gravity",
    button: "Gravity",
    legend: "Temporal drag (log scale)",
    what: "the gravitational clock lag alone (labReadings.layers(...).gravity)",
  },
  {
    key: "magnetic",
    slug: "magnetic-energy",
    title: "Magnetic field energy",
    button: "Magnetic energy",
    legend: "Temporal drag (log scale)",
    what: "the clock lag from the magnets' own field energy (labReadings.layers(...).magnetic); above Level 3 each chamber's local magnetic field energy, carried with the chamber matter",
  },
  {
    key: "overlap",
    slug: "magnetic-interference",
    title: "Magnetic interference (where two magnets' fields cross)",
    button: "Magnetic interference",
    legend: "Interference energy · opposed ← → aligned",
    what: "his interference map: where two magnets' fields cross, the signed energy density B₁·B₂/μ₀ in J/m³ from his overlapDensity (viewer.js:643), positive where the fields are aligned (adds energy), negative where they are opposed (removes it); one ingredient of the temporal field",
  },
  {
    key: "both",
    slug: "temporal-field",
    title: "Temporal field (gravity + magnetic energy + interference)",
    button: "Temporal field",
    legend: "Temporal drag (log scale)",
    what: "the combined clock lag, gravity joined with the magnetic energy and interference terms (labReadings.layers(...).total); gravity dominates it by many orders of magnitude",
  },
  {
    key: "stacks",
    slug: "stacks-own-lag",
    title: "Stacks' own lag",
    button: "Ring stacks’ own field",
    legend: "Stacks’ own lag (log scale)",
    what: "the ring stacks' own clock lag from the moving rings' energy alone (labReadings.layers(...).stacks), about 10⁻¹⁸, on its own scale; his button exists at levels 10 and 11 only",
  },
] as const;
type FieldLayer = (typeof FIELD_LAYERS)[number];

/** His frame object (frameState, viewer.js:623-640) for the paint functions, centred, unprojected. */
function hisFrame(get: LabGetter, c: Controls, t: number, tesla: number): Any {
  const { R } = libs(get);
  const s = stage(get, c, t, tesla);
  const instant =
    s.cfg.kind === "shell" || s.cfg.kind === "cluster"
      ? memo(
          get,
          `tka-instant-${JSON.stringify(c)}-${tesla}`,
          () => R.sources(s.cfg, 0, s.spin, tesla, R.frame(s.cfg, 0), false)[0],
        )
      : R.sources(s.cfg, s.time, s.spin, tesla, s.scene, false)[0];
  return {
    config: s.cfg,
    t: s.time,
    scene: s.scene,
    bodies: { bodies: s.bodies },
    sets: s.sets,
    instant,
    center: [0, 0, 0],
    side: s.side,
    project: (q: P3) => q,
    stage: s,
  };
}
/** One of his paint functions with `field` (and `element`, for the slice select) bound. */
function hisPaint(
  get: LabGetter,
  name: "paintWell" | "paintSlices" | "paintLattice",
  layer: string,
  slice = "all",
) {
  return memo(get, `tka-paint-${name}-${layer}-${slice}`, () => {
    const make = get<(v: Any) => Any>(`his:${name}|field|element`);
    return make({ field: layer, element: (id: string) => ({ value: id === "slice" ? slice : "" }) });
  });
}
interface Drawn {
  segs: { a: P3; b: P3; v: Any }[];
  polys: P3[][];
  norm: Any;
  f: Any;
}
/** Runs one of his paint functions on a display list that records instead of drawing. */
function paintOnce(
  get: LabGetter,
  name: "paintWell" | "paintSlices" | "paintLattice",
  layer: string,
  c: Controls,
  t: number,
  tesla: number,
  slice = "all",
): Drawn {
  const f = hisFrame(get, c, t, tesla);
  // tint is his hook for a segment's colour; handing back the normalized value keeps it per segment
  if (name !== "paintWell") f.tint = (n: number) => n;
  const out: Drawn = { segs: [], polys: [], norm: null, f };
  const list = {
    seg: (a: P3, b: P3, v: Any) => out.segs.push({ a, b, v }),
    poly: (q: P3[]) => out.polys.push(q),
  };
  out.norm = hisPaint(get, name, layer, slice)(list, f);
  return out;
}
/** Where the clock is in his play loop. Continuous: the field is rebuilt every frame, so it flows. */
const frameTime = (t: number) => ((t / LOOP) % 1) * LOOP;
const layerControls = (p: Any, _layer: FieldLayer) => controls(p);

/** His legend readout (legend, viewer.js:1020): title and the normalizer's min and max. */
function legendText(get: LabGetter, layer: FieldLayer, norm: Any): string {
  if (!norm)
    return `${layer.legend}: nothing to draw here${layer.key === "stacks" ? " (no ring stacks below level 10)" : ""}`;
  const lag = get<(v: number) => string>("his:lag");
  const fmt = (v: number) =>
    norm.density ? `${v < 0 ? "−" : ""}${Math.abs(v).toExponential(1)} J/m³` : lag(3600 * v);
  return `${layer.legend}: ${fmt(norm.min)} … ${fmt(norm.max)}`;
}
/** His own palette for a field layer (lab/viewer.js:585-592); interference is his signed magenta/green. */
const hisPalette = (key: string) =>
  key === "overlap"
    ? "magenta-green"
    : ((
        {
          both: "field-temporal",
          gravity: "field-gravity",
          magnetic: "field-magnetic",
          stacks: "field-stacks",
        } as Record<string, string>
      )[key] ?? "field-temporal");
const segLine = (
  label: string,
  segs: Drawn["segs"],
  side: number,
  pal: string,
  extra: Partial<Series> = {},
  join = false,
) => {
  const signed = pal === "magenta-green";
  if (join) return joined(label, segs, side, pal, extra);
  const n = segs.length * 3;
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  const z = new Float64Array(n);
  const v = new Float64Array(n);
  for (let i = 0, k = 0; i < segs.length; i++, k += 3) {
    const s = segs[i] as Drawn["segs"][number];
    x[k] = (s.a[0] ?? 0) / side;
    x[k + 1] = (s.b[0] ?? 0) / side;
    y[k] = (s.a[1] ?? 0) / side;
    y[k + 1] = (s.b[1] ?? 0) / side;
    z[k] = (s.a[2] ?? 0) / side;
    z[k + 1] = (s.b[2] ?? 0) / side;
    x[k + 2] = y[k + 2] = z[k + 2] = Number.NaN;
    v[k] = v[k + 1] = v[k + 2] = typeof s.v === "number" ? s.v : Number.NaN;
  }
  return {
    kind: "line",
    label,
    x,
    y,
    z,
    c: v,
    colormap: pal,
    cRange: signed ? [-1, 1] : [0, 1],
    ...extra,
  } as Series;
};
/**
 * His segments as polylines: a segment starting where the last one ended continues the run, so a
 * traced line is one stroke instead of beads. Each vertex carries the colour of the segment ending there.
 */
function joined(
  label: string,
  segs: Drawn["segs"],
  side: number,
  pal: string,
  extra: Partial<Series>,
): Series {
  const x: number[] = [];
  const y: number[] = [];
  const z: number[] = [];
  const v: number[] = [];
  const push = (q: P3, c: number) => {
    x.push((q[0] ?? 0) / side);
    y.push((q[1] ?? 0) / side);
    z.push((q[2] ?? 0) / side);
    v.push(c);
  };
  let last: P3 | null = null;
  for (const s of segs) {
    const c = typeof s.v === "number" ? s.v : Number.NaN;
    if (!last || s.a[0] !== last[0] || s.a[1] !== last[1] || s.a[2] !== last[2]) {
      if (last) push([Number.NaN, Number.NaN, Number.NaN], Number.NaN);
      push(s.a, c);
    }
    push(s.b, c);
    last = s.b;
  }
  return {
    kind: "line",
    label,
    x,
    y,
    z,
    c: v,
    colormap: pal,
    cRange: pal === "magenta-green" ? [-1, 1] : [0, 1],
    ...extra,
  } as Series;
}
/** His warped lattice (paintLattice) of one layer: frame edges and the inner segments by value. */
function latticeSeries(get: LabGetter, layer: string, c: Controls, t: number, tesla: number): Series[] {
  const d = memoLast(get, `tka-lattice-${layer}`, `${JSON.stringify(c)}-${tesla}-${frameTime(t)}`, () =>
    paintOnce(get, "paintLattice", layer, c, frameTime(t), tesla),
  );
  const side = d.f.side;
  const pal = hisPalette(layer);
  const L = FIELD_LAYERS.find((l) => l.key === layer) ?? FIELD_LAYERS[3];
  const inner = d.segs.filter((s) => typeof s.v === "number");
  const rim = d.segs.filter((s) => typeof s.v !== "number");
  const out: Series[] = [];
  if (rim.length) out.push({ ...segLine("Lattice frame", rim, side, pal), c: undefined } as Series);
  if (inner.length) out.push(segLine(`Warped lattice · ${legendText(get, L, d.norm)}`, inner, side, pal));
  return out;
}
/** His contour segments on one slice plane, in that plane's own axes (labCamera's xy, xz, yz). */
function planeLines(label: string, segs: Drawn["segs"], side: number, plane: string, pal: string): Series {
  const signed = pal === "magenta-green";
  const [a, b] = plane === "xz" ? [0, 2] : plane === "yz" ? [1, 2] : [0, 1];
  const x: number[] = [];
  const y: number[] = [];
  const c: number[] = [];
  for (const s of segs) {
    x.push((s.a[a] ?? 0) / side, (s.b[a] ?? 0) / side, Number.NaN);
    y.push((s.a[b] ?? 0) / side, (s.b[b] ?? 0) / side, Number.NaN);
    const w = typeof s.v === "number" ? s.v : Number.NaN;
    c.push(w, w, w);
  }
  return {
    kind: "line",
    label: `His contour lines · ${label}`,
    x,
    y,
    c,
    colormap: pal,
    cRange: signed ? [-1, 1] : [0, 1],
  } as Series;
}
const sliceOptions = [
  { value: 0, label: "Three planes" },
  { value: 1, label: "Orbital plane" },
  { value: 2, label: "Vertical X–Z" },
  { value: 3, label: "Vertical Y–Z" },
];
const SLICES = ["all", "xy", "xz", "yz"] as const;
/** His contour cuts, read from his paintSlices text (viewer.js:740). */
function hisCuts(get: LabGetter, signed: boolean): number[] {
  return memo(get, `tka-cuts-${signed}`, () => {
    const text = String(get("his:paintSlices"));
    const m = /cuts=signed\?\[([^\]]*)\]:\[([^\]]*)\]/.exec(text);
    if (!m) throw new Error("paintSlices: no cuts");
    return (m[signed ? 1 : 2] as string).split(",").map(Number);
  });
}

function layerDefs(layer: FieldLayer): PlotDef[] {
  const signed = layer.key === "overlap";
  const pal = hisPalette(layer.key);
  const startLevel = layer.key === "stacks" ? 10 : 1;
  const params = [levelParam(1, 11, startLevel), betaParam, sourceParam, teslaParam, familyParam];
  const topics = ["magnetic-sources", "field-interference", "wells-and-waves"];
  const words = `${layer.title}: ${layer.what}. Layers searchable as gravity, magnetic, interference, overlap.`;
  const calls = (fn: string) =>
    `his ${fn}(list, f) from lab/viewer.js, run unmodified with field = '${layer.key}' (his “${layer.button}” button); f = frameState: config = configuration(level, β, source), scene = labReadings.frame(config, t), sets = labReadings.sources(config, t, spin, tesla, scene, config.kind!=='chamber'), instant = labReadings.sources(config, t, spin, tesla, scene, false)[0]; values = ${layer.key === "overlap" ? "overlapDensity(f, p)" : `labReadings.layers(config, scene, sets, p).${layer.key === "both" ? "total" : layer.key}`}, normalized by his normalizer(values); family (levels 10-11)`;
  const key = (p: Any, t: number) => `${JSON.stringify(layerControls(p, layer))}-${p.tesla}-${frameTime(t)}`;
  return [
    {
      id: `toolkit-layer-${layer.slug}-lattice`,
      unlisted: true,
      title: `${layer.title}: warped lattice`,
      topics,
      source: { file: VIEWER, lines: [660, 690] },
      calls: calls("paintLattice"),
      his: ["paintLattice|field|element", "lag"],
      params,
      dims: 3,
      animate: true,
      axes: unitBox(),
      note: `${words} His default view: his paintLattice samples a 3D grid over ±0.66 of the view, normalizes it, and pulls each node toward slower clocks (or stronger interference); every segment is drawn where he draws it, coloured by its normalized value. Plays his 9.5 s loop continuously.`,
      series: (get, p, t) => {
        const c = layerControls(p, layer);
        const out = latticeSeries(get, layer.key, c, t, p.tesla);
        const side = hisFrame(get, c, frameTime(t), p.tesla).side;
        return out.length
          ? out.map((s, i) =>
              i === 0
                ? { ...s, label: `${LEVEL_TITLES[c.level]} · 1 unit = ${distText(side)} · ${s.label}` }
                : s,
            )
          : [
              path(`${LEVEL_TITLES[c.level]} · ${legendText(get, layer, null)}`, [
                [0, 0, 0],
                [0, 0, 0],
              ]),
            ];
      },
    },
    {
      id: `toolkit-layer-${layer.slug}-well`,
      unlisted: true,
      title: `${layer.title}: clock-rate well`,
      topics,
      source: { file: VIEWER, lines: [693, 716] },
      calls: `${calls("paintWell")}; surface f.surface on his node grid × detail`,
      his: ["paintWell|field|element", "lag"],
      params: [...params, RESOLUTION],
      dims: 3,
      animate: true,
      axes: {
        x: { label: "x ÷ view half-width", range: [-1, 1] },
        y: { label: "y ÷ view half-width", range: [-1, 1] },
        z: {
          label: "well depth ÷ view half-width (−0.6 × his normalized value)",
          range: [-1, 1], // same span as x and y, so his well keeps its true depth (0.6 of the half-width)
        },
      },
      note: `${words} His well view over the orbital plane: his paintWell lays the grid, normalizes it and sets each node's depth; the surface is his own height function f.surface at his nodes. Plays his 9.5 s loop continuously.`,
      series: (get, p, t) =>
        memoLast(get, `tka-well-${layer.key}`, `${key(p, t)}-${p.detail}`, () => {
          const d = paintOnce(get, "paintWell", layer.key, layerControls(p, layer), frameTime(t), p.tesla);
          const cols = Math.round(Math.sqrt(d.polys.length));
          const n = detailed(p, cols + 1);
          const side = d.f.side;
          const z = d.norm
            ? grid([-1, 1], [-1, 1], n, n, (a, b) => d.f.surface(a * side, b * side) / side)
            : new Float32Array(n * n).fill(Number.NaN);
          return [
            {
              kind: "surface",
              label: `${LEVEL_TITLES[d.f.config.level]} · ${legendText(get, layer, d.norm)} · 1 unit = ${distText(side)}`,
              nx: n,
              ny: n,
              x: [-1, 1],
              y: [-1, 1],
              z,
              colormap: pal,
              range: signed ? [-0.6, 0.6] : [-0.6, 0],
            },
          ] as Series[];
        }),
    },
    {
      id: `toolkit-layer-${layer.slug}-slices-3d`,
      unlisted: true,
      title: `${layer.title}: contour slices`,
      topics,
      source: { file: VIEWER, lines: [731, 756] },
      calls: `${calls("paintSlices")} with element('slice').value = slice; his marching(grid, cols, cut) at his cuts, on his labCamera.plane planes`,
      his: ["paintSlices|field|element", "paintSlices", "lag"],
      params: [
        ...params,
        {
          id: "slice",
          label: "slice (his #slice)",
          min: 0,
          max: 3,
          step: 1,
          value: 0,
          options: sliceOptions,
        },
      ],
      dims: 3,
      animate: true,
      axes: unitBox(),
      note: `${words} His contour slices view: his paintSlices samples the planes, normalizes them and traces his contour cuts with his marching squares; every segment is drawn where he draws it, coloured by its cut. Plays his 9.5 s loop continuously.`,
      series: (get, p, t) =>
        memoLast(get, `tka-slices3-${layer.key}`, `${p.slice}-${key(p, t)}`, () => {
          const slice = pick(SLICES, p.slice ?? 0);
          const d = paintOnce(
            get,
            "paintSlices",
            layer.key,
            layerControls(p, layer),
            frameTime(t),
            p.tesla,
            slice,
          );
          const side = d.f.side;
          const outline = d.polys.flatMap((q) => [...q, q[0] as P3, [Number.NaN, Number.NaN, Number.NaN]]);
          const out: Series[] = [
            path(
              `${LEVEL_TITLES[d.f.config.level]} · ${slice === "all" ? "three planes" : sliceOptions[(p.slice ?? 0) as number]?.label} · 1 unit = ${distText(side)}`,
              outline.map((q) => q.map((v) => v / side)),
              { dashed: true },
            ),
          ];
          if (d.segs.length) out.push(segLine(legendText(get, layer, d.norm), d.segs, side, pal));
          return out;
        }),
    },
    {
      id: `toolkit-layer-${layer.slug}-slice-map`,
      unlisted: true,
      title: `${layer.title}: slice heat map`,
      topics,
      source: { file: VIEWER, lines: [731, 756] },
      calls: `${calls("paintSlices")} with element('slice').value = slice; heat map = his normalizer's f(sampledField(f, labCamera.plane(slice, u, v))) on a (40·detail + 1)² grid, contours at his cuts`,
      his: ["paintSlices|field|element", "paintSlices", "sampledField|field", "lag"],
      params: [
        ...params,
        {
          id: "slice",
          label: "slice (his #slice)",
          min: 1,
          max: 3,
          step: 1,
          value: 1,
          options: sliceOptions.slice(1),
        },
        RESOLUTION,
      ],
      animate: true,
      axes: {
        x: { label: "first in-plane axis ÷ view half-width", range: [-1, 1] },
        y: { label: "second in-plane axis ÷ view half-width", range: [-1, 1] },
      },
      note: `${words} One of his slice planes flat, as his “Look down” shows it: his own contour segments (paintSlices with his marching squares at his cuts) drawn in the plane, over a heat map of his normalized value (the scale his view colours and contours by: ${signed ? "−1 opposed … +1 aligned" : "0 … 1 on his log scale"}), with contour lines at his cuts; the legend's physical range is in the label. Plane axes are his labCamera.plane axes (orbital plane x, y; X–Z x, z; Y–Z y, z).`,
      series: (get, p, t) =>
        memoLast(get, `tka-slicemap-${layer.key}`, `${p.slice}-${p.detail}-${key(p, t)}`, () => {
          const slice = pick(SLICES, p.slice ?? 1);
          const c = layerControls(p, layer);
          const d = paintOnce(get, "paintSlices", layer.key, c, frameTime(t), p.tesla, slice);
          const plane = get<Any>("labCamera").plane;
          const sample = memo(get, `tka-sampled-${layer.key}`, () =>
            get<(v: Any) => (f: Any, q: P3) => number>("his:sampledField|field")({ field: layer.key }),
          );
          const side = d.f.side;
          const n = detailed(p, 41);
          const v = d.norm
            ? grid([-1, 1], [-1, 1], n, n, (a, b) => {
                const w = sample(d.f, plane(slice, a * side, b * side));
                return Number.isFinite(w) ? d.norm.f(w) : Number.NaN;
              })
            : new Float32Array(n * n).fill(Number.NaN);
          return [
            {
              kind: "heatmap",
              label: `${LEVEL_TITLES[d.f.config.level]} · ${legendText(get, layer, d.norm)} · 1 unit = ${distText(side)}`,
              nx: n,
              ny: n,
              x: [-1, 1],
              y: [-1, 1],
              v,
              colormap: pal,
              range: signed ? [-1, 1] : [0, 1],
              contours: hisCuts(get, signed),
            },
            ...(d.segs.length ? [planeLines(legendText(get, layer, d.norm), d.segs, side, slice, pal)] : []),
          ] as Series[];
        }),
    },
  ];
}

// --- One field plot, many styles ----------------------------------------------------------------
// Leo: one Style choice (his lattice, arrows, field lines, slices, well) and one Layer choice (his
// field buttons) instead of a plot per combination. Every value is his: sampledField and normalizer
// from lab/viewer.js run unmodified, his source fields for the magnetic arrows and lines.
const FIELD_STYLES = ["lattice", "vectors", "lines", "slices", "well", "none"] as const;
const styleParam = {
  id: "style",
  label: "Style",
  min: 0,
  max: 4,
  step: 1,
  value: 0,
  options: opts(
    "Warped lattice (his)",
    "Vector field",
    "Field lines",
    "Contour slices (his)",
    "Clock-rate well (his)",
  ),
};
/** The part scenes add "Parts only" to his views; they open on his page-load view (warped lattice). */
const partStyleParam = {
  ...styleParam,
  max: 5,
  value: 0,
  options: [...styleParam.options, { value: 5, label: "Parts only (no field)" }],
};
const layerParam = (value = 3) => ({
  id: "layer",
  label: "Layer (his field buttons)",
  min: 0,
  max: FIELD_LAYERS.length - 1,
  step: 1,
  value,
  options: FIELD_LAYERS.map((l, i) => ({ value: i, label: l.button })),
});
const sliceParam = {
  id: "slice",
  label: "slice (his #slice)",
  min: 0,
  max: 3,
  step: 1,
  value: 0,
  options: sliceOptions,
};

/** His sampledField and normalizer with `field` bound to one layer. */
function hisSampler(get: LabGetter, layer: string) {
  return memo(get, `tka-sampler-${layer}`, () => ({
    sample: get<(v: Any) => (f: Any, q: P3) => number>("his:sampledField|field")({ field: layer }),
    normalize: get<(v: Any) => (values: number[]) => Any>("his:normalizer|field")({ field: layer }),
  }));
}

/** His field on an m³ cube over ±half of the view, normalized his way; flat index (k·m + j)·m + i. */
function fieldCube(get: LabGetter, layer: string, f: Any, m: number, half: number) {
  const { sample, normalize } = hisSampler(get, layer);
  const raw = new Float64Array(m * m * m);
  const at = (i: number) => -half + (2 * half * i) / (m - 1);
  for (let k = 0, q = 0; k < m; k++)
    for (let j = 0; j < m; j++)
      for (let i = 0; i < m; i++, q++) {
        const v = sample(f, [at(i), at(j), at(k)]);
        raw[q] = typeof v === "number" ? v : Number.NaN;
      }
  const norm = normalize(Array.from(raw));
  const level = new Float64Array(raw.length);
  for (let q = 0; q < raw.length; q++) level[q] = norm ? norm.f(raw[q]) : 0;
  return { level, norm, m, half };
}
type Cube = ReturnType<typeof fieldCube>;

/** Trilinear value of the cube at a point (plotting refinement between his samples). */
function cubeAt(c: Cube, p: P3): number {
  const { m, half, level } = c;
  const g = (v: number) => Math.max(0, Math.min(m - 1.000001, ((v + half) / (2 * half)) * (m - 1)));
  const x = g(p[0] ?? 0);
  const y = g(p[1] ?? 0);
  const z = g(p[2] ?? 0);
  const i = Math.floor(x);
  const j = Math.floor(y);
  const k = Math.floor(z);
  const fx = x - i;
  const fy = y - j;
  const fz = z - k;
  const L = (a: number, b: number, cc: number) => level[(cc * m + b) * m + a] as number;
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  return lerp(
    lerp(lerp(L(i, j, k), L(i + 1, j, k), fx), lerp(L(i, j + 1, k), L(i + 1, j + 1, k), fx), fy),
    lerp(
      lerp(L(i, j, k + 1), L(i + 1, j, k + 1), fx),
      lerp(L(i, j + 1, k + 1), L(i + 1, j + 1, k + 1), fx),
      fy,
    ),
    fz,
  );
}
/** Gradient of the normalized field: toward slower clocks (or toward aligned interference). */
function cubeGrad(c: Cube, p: P3): P3 {
  const h = c.half / (c.m - 1);
  return [0, 1, 2].map((a) => {
    const lo = [...p];
    const hi = [...p];
    lo[a] = (lo[a] ?? 0) - h;
    hi[a] = (hi[a] ?? 0) + h;
    return (cubeAt(c, hi) - cubeAt(c, lo)) / (2 * h);
  });
}

/** His magnetic field at a point: the sum his paintLines' fieldAt takes (viewer.js:763-774). */
function hisB(get: LabGetter, f: Any): (x: P3) => P3 | null {
  const { T } = libs(get);
  const set = f.instant;
  const many = set.list.length > 40;
  const sources: Any[] = many
    ? set.groups.filter((g: Any) => Math.hypot(...g.m) > 0).map((g: Any) => ({ p: g.p, r: g.r, m: g.m }))
    : set.list.filter((s: Any) => !s.smeared);
  return (x) => {
    const b = [0, 0, 0];
    for (const s of sources) {
      const v = s.at ? T.field({ list: [s], t: set.t }, x, true) : T.fieldOf(s, x);
      if (!v) return null;
      b[0] += v[0];
      b[1] += v[1];
      b[2] += v[2];
    }
    return b;
  };
}

/** Classical RK4 along a direction field, unit steps of h, both ways from a seed. */
function streamline(
  dir: (p: P3) => P3 | null,
  seed: P3,
  h: number,
  steps: number,
  inside: (p: P3) => boolean,
): P3[] {
  const unit = (p: P3): P3 | null => {
    const d = dir(p);
    if (!d) return null;
    const n = Math.hypot(...d);
    return n > 0 && Number.isFinite(n) ? d.map((v) => v / n) : null;
  };
  const run = (sign: number) => {
    const out: P3[] = [];
    let p = seed;
    for (let s = 0; s < steps; s++) {
      const k1 = unit(p);
      if (!k1) break;
      const k2 = unit(p.map((v, i) => v + (sign * h * (k1[i] as number)) / 2));
      if (!k2) break;
      const k3 = unit(p.map((v, i) => v + (sign * h * (k2[i] as number)) / 2));
      if (!k3) break;
      const k4 = unit(p.map((v, i) => v + sign * h * (k3[i] as number)));
      if (!k4) break;
      const q = p.map(
        (v, i) =>
          v +
          ((sign * h) / 6) *
            ((k1[i] as number) + 2 * (k2[i] as number) + 2 * (k3[i] as number) + (k4[i] as number)),
      );
      if (!inside(q)) break;
      // a closed or stalled line: stop when it comes back on itself
      if (out.length > 8 && Math.hypot(...q.map((v, i) => v - (seed[i] as number))) < h / 2) break;
      out.push(q);
      p = q;
    }
    return out;
  };
  return [...run(-1).reverse(), seed, ...run(1)];
}

/** Lines as one NaN-broken series, each point coloured by c(p). */
function polylines(
  label: string,
  L: P3[][],
  side: number,
  c: (p: P3) => number,
  pal: string,
  extra: Partial<Series> = {},
): Series {
  const x: number[] = [];
  const y: number[] = [];
  const z: number[] = [];
  const v: number[] = [];
  for (const line of L) {
    if (line.length < 2) continue;
    for (const p of line) {
      x.push((p[0] ?? 0) / side);
      y.push((p[1] ?? 0) / side);
      z.push((p[2] ?? 0) / side);
      v.push(c(p));
    }
    x.push(Number.NaN);
    y.push(Number.NaN);
    z.push(Number.NaN);
    v.push(Number.NaN);
  }
  return {
    kind: "line",
    label,
    x,
    y,
    z,
    c: v,
    colormap: pal,
    cRange: pal === "magenta-green" ? [-1, 1] : [0, 1],
    ...extra,
  } as Series;
}

/** His frame object for a plot's params at play time t (tests read his field from the same frame). */
export const fieldFrame = (get: LabGetter, p: Any, t: number) =>
  hisFrame(get, controls(p), frameTime(t), p.tesla ?? 1);

/** The chosen style of the chosen layer, in the scene's units (÷ the view half-width). */
function styledField(get: LabGetter, p: Any, t: number): Series[] {
  const c = controls(p);
  const layer = pick(FIELD_LAYERS, p.layer ?? 3);
  const style = pick(FIELD_STYLES, p.style ?? 0);
  const pal = hisPalette(layer.key);
  const signed = layer.key === "overlap";
  const tesla = p.tesla ?? 1;
  const time = frameTime(t);
  const detail = p.detail ?? 1;
  const key = `${JSON.stringify(c)}-${tesla}-${time}-${detail}`;
  if (style === "none") return [];
  if (style === "lattice") return latticeSeries(get, layer.key, c, t, tesla);
  if (style === "slices")
    return memoLast(get, "tka-style-slices", `${layer.key}-${p.slice ?? 0}-${key}`, () => {
      const d = paintOnce(get, "paintSlices", layer.key, c, time, tesla, pick(SLICES, p.slice ?? 0));
      const side = d.f.side;
      const outline = d.polys.flatMap((q) => [...q, q[0] as P3, [Number.NaN, Number.NaN, Number.NaN]]);
      const out: Series[] = [
        path(
          "His slice planes",
          outline.map((q) => q.map((v) => v / side)),
          { dashed: true },
        ),
      ];
      if (d.segs.length) out.push(segLine(legendText(get, layer, d.norm), d.segs, side, pal));
      return out;
    });
  if (style === "well")
    return memoLast(get, "tka-style-well", `${layer.key}-${key}`, () => {
      const d = paintOnce(get, "paintWell", layer.key, c, time, tesla);
      const cols = Math.round(Math.sqrt(d.polys.length));
      const n = detailed(p, cols + 1);
      const side = d.f.side;
      const z = d.norm
        ? grid([-1, 1], [-1, 1], n, n, (a, b) => d.f.surface(a * side, b * side) / side)
        : new Float32Array(n * n).fill(Number.NaN);
      return [
        {
          kind: "surface",
          label: `${legendText(get, layer, d.norm)} · well depth = −0.6 × his normalized value · ${n}² nodes (his ${cols + 1}²)`,
          nx: n,
          ny: n,
          x: [-1, 1],
          y: [-1, 1],
          z,
          colormap: pal,
          range: signed ? [-0.6, 0.6] : [-0.6, 0],
        },
      ] as Series[];
    });
  return memoLast(get, `tka-style-${style}`, `${layer.key}-${key}`, () => {
    const f = hisFrame(get, c, time, tesla);
    const side: number = f.side;
    const half = 0.66 * side; // his lattice's span
    const magnetic = layer.key === "magnetic";
    const B = magnetic && tesla > 0 ? hisB(get, f) : null;
    const cube = fieldCube(get, layer.key, f, detailed({ detail }, 9), half);
    const inside = (q: P3) => q.every((v) => Math.abs(v) <= half);
    const legend = legendText(get, layer, cube.norm);
    if (style === "vectors") {
      const n = detailed({ detail }, 9);
      const cell = (2 * half) / (n - 1);
      const O: number[] = [];
      const D: number[] = [];
      const Q: P3[] = [];
      for (let k = 0; k < n; k++)
        for (let j = 0; j < n; j++)
          for (let i = 0; i < n; i++) Q.push([-half + i * cell, -half + j * cell, -half + k * cell]);
      // B arrows: his direction, length by log|B| over the grid as his paintLines shades (.35 + .65t, viewer.js:820-826)
      const Bs = B ? Q.map((q) => B(q)) : [];
      const logs = Bs.map((b) => (b ? Math.log(Math.hypot(...b)) : Number.NaN)).filter(Number.isFinite);
      const llo = Math.min(...logs);
      const lhi = Math.max(...logs);
      Q.forEach((q, idx) => {
        let d: P3 | null = null;
        if (B) {
          const b = Bs[idx];
          const m = b ? Math.hypot(...b) : 0;
          const tt = lhi > llo ? (Math.log(m) - llo) / (lhi - llo) : 0.5;
          if (b && m) d = b.map((v) => (0.5 * cell * (0.35 + 0.65 * tt) * v) / m);
        } else {
          // his lattice pull: 0.6·cell·tanh(5|∇|)/|∇| along ∇ of his normalized value (viewer.js:670-673)
          const g = cubeGrad(cube, q).map((v) => v * cell * 0.5);
          const size = Math.hypot(...g);
          if (size) d = g.map((v) => (0.6 * cell * Math.tanh(5 * size) * v) / size);
        }
        if (!d) return;
        O.push((q[0] as number) / side, (q[1] as number) / side, (q[2] as number) / side);
        D.push((d[0] as number) / side, (d[1] as number) / side, (d[2] as number) / side);
      });
      return [
        {
          kind: "vectors",
          label: `${B ? "His magnetic field B (direction; length and colour by log |B|, as his field lines are shaded)" : `Pull toward ${signed ? "aligned interference" : "slower clocks"}: his lattice pull at every node`} · ${legend} · ${n}³ arrows`,
          origins: new Float32Array(O),
          dirs: new Float32Array(D),
          // engine fields from tm-rust-engine d4a6263; ignored until research-app has them
          colorBy: "magnitude",
          colormap: pal,
        } as unknown as Series,
      ];
    }
    // field lines: RK4 through his B, or through ∇ of his normalized field (steepest climb in clock lag)
    const k = detailed({ detail }, 3);
    const seeds: P3[] = [];
    const at = (a: number) => -half + (2 * half * (a + 0.5)) / k;
    for (let a = 0; a < k; a++)
      for (let b = 0; b < k; b++) for (let e = 0; e < k; e++) seeds.push([at(a), at(b), at(e)]);
    const dir = B ?? ((q: P3) => cubeGrad(cube, q));
    const h = half / (20 * Math.max(1, detail));
    const L = seeds.map((s) => streamline(dir, s, h, 120 * Math.max(1, detail), inside));
    return [
      polylines(
        `${B ? "Field lines of his B (RK4 through his source fields)" : `Field lines of his ${layer.button.toLowerCase()} (RK4 along its gradient)`} · ${legend} · ${L.length} seeds`,
        L,
        side,
        (q) => cubeAt(cube, q),
        pal,
      ),
    ];
  });
}

// --- 2D helpers ------------------------------------------------------------------------------
const lagAxis = (label: string) => ({
  label,
  sym: "Lam" as const,
  unit: "s per hour",
  scale: "log" as const,
});
const positive = (x: number[], y: (number | null | undefined)[]) => {
  const X: number[] = [];
  const Y: number[] = [];
  x.forEach((v, i) => {
    const w = y[i];
    if (typeof w === "number" && Number.isFinite(w) && w > 0) {
      X.push(v);
      Y.push(w);
    }
  });
  return { x: X, y: Y };
};

/** His hostConfigs (viewer.js:132) for these controls. */
function hostsFor(get: LabGetter, c: Controls) {
  if (c.inner === "alternate") {
    const [a, b] = alternates(get, c.beta, c.source, c.primary === "compact");
    return { six: a.alternate, seven: b.alternate };
  }
  const { L } = libs(get);
  return {
    six: L.configuration(6, c.beta, false, c.source),
    seven: L.configuration(7, c.beta, false, c.source),
  };
}
function hostsAt(get: LabGetter, beta: number) {
  const { L } = libs(get);
  return { six: L.configuration(6, beta, false, "all"), seven: L.configuration(7, beta, false, "all") };
}

export const defs: PlotDef[] = [
  // --- The 3D stage -----------------------------------------------------------------------------
  {
    id: "toolkit-level-scene",
    title: "Toolkit levels 1–11: the formation in 3D",
    topics: [
      "time-chamber",
      "time-cube",
      "time-planet",
      "time-pair",
      "time-ring",
      "ring-array",
      "held-structures",
    ],
    source: { file: VIEWER, lines: [2247, 2281] },
    calls: `cfg = level≤7 ? fieldLab.configuration(level, β, false, source) : level 8 ? labReadings.galaxy('cluster', {suns:1e12, hole:.01, radius:PC·2639.728456, unit:7}, β, source) : level 9 ? labReadings.einstein({size:10, unit:2}) : labReadings.stackWell({hold:'limit', size:1, layers:10, step:.3, family:'riding', frame:'cavity', turn:0, layout}); ${SCENE_CALLS}; field drawn by style (his view: lattice, vectors, lines, slices, well) of layer (his field button) with sampledField(f, p) and normalizer(values), slice for his #slice, detail for the sample density`,
    params: [
      levelParam(),
      styleParam,
      layerParam(),
      betaParam,
      sourceParam,
      teslaParam,
      nearParam,
      distanceParam,
      sliceParam,
      RESOLUTION,
    ],
    dims: 3,
    animate: true,
    axes: unitBox(),
    note: `${SCENE_NOTE} ${STYLE_NOTE}`,
    his: SCENE_HIS,
    series: (get, p, t) => sceneSeries(get, p, t),
  },
  {
    id: "toolkit-level-variant-scene",
    title:
      "Toolkit level variants: archive chamber, research network, breathing planet, tide-screened rings, black-hole comparison",
    topics: ["time-cube", "time-planet", "ring-array"],
    source: { file: VIEWER, lines: [120, 131] },
    calls: `fieldLab.configuration(1, 0, original, 'all'); fieldLab.setNetwork({layout, size: networkSize, pulse}) then fieldLab.configuration(level, 0, false, 'all') (levels 3-4, network put back after); clockDesigns.alternatives(0, .03, planetLoss, primary==='compact', 'all')[level−6].alternate when inner = alternate; labReadings.galaxy(design, …, 0, 'all'); ${SCENE_CALLS}`,
    params: [
      levelParam(1, 8),
      {
        id: "original",
        label: "level 1: original",
        min: 0,
        max: 1,
        step: 1,
        value: 0,
        options: opts("Building-block chamber", "Archive chamber (?original=1)"),
      },
      {
        id: "layout",
        label: "level 3: layout",
        min: 0,
        max: 2,
        step: 1,
        value: 0,
        options: opts(
          "Diamond lattice, flipped sublattices",
          "Diamond lattice, cubes in step",
          "Research network (48 chambers)",
        ),
      },
      {
        id: "networkSize",
        label: "level 3: networkSize",
        min: 0,
        max: 2,
        step: 1,
        value: 1,
        options: opts("38 cubes", "56 cubes", "116 cubes"),
      },
      {
        id: "pulse",
        label: "level 4: pulse",
        min: 0,
        max: 0.01,
        step: 0.01,
        value: 0,
        options: [
          { value: 0, label: "Steady diamond lattice" },
          { value: 0.01, label: "Breathing ±1% each day" },
        ],
      },
      {
        id: "inner",
        label: "levels 6-7: inner layout",
        min: 0,
        max: 1,
        step: 1,
        value: 0,
        options: opts("Baseline rings", "Tide-screened rings"),
      },
      {
        id: "primary",
        label: "level 7: primary",
        min: 0,
        max: 1,
        step: 1,
        value: 0,
        options: opts("Same-mass white dwarf", "Original radius"),
      },
      {
        id: "design",
        label: "level 8: design",
        min: 0,
        max: 1,
        step: 1,
        value: 0,
        options: opts("Hollow galaxy", "Black-hole comparison"),
      },
    ],
    dims: 3,
    animate: true,
    axes: unitBox(),
    note: `Each control acts on its own level, as on his page. ${SCENE_NOTE}`,
    his: SCENE_HIS,
    series: (get, p, t) => sceneSeries(get, p, t),
  },
  {
    id: "toolkit-held-structure-scene",
    title: "Toolkit levels 9–11: Einstein cluster and held wells with ring stacks",
    topics: ["held-structures"],
    source: { file: READINGS, lines: [29, 79] },
    calls: `level 9: labReadings.einstein({size: einsteinSize, unit: einsteinUnit}); levels 10-11: labReadings.stackWell({hold, size, layers, step, family:'riding', frame, turn, layout}); ${SCENE_CALLS}`,
    params: [
      levelParam(9, 11),
      {
        id: "einsteinUnit",
        label: "level 9: einsteinUnit",
        min: 2,
        max: 4,
        step: 1,
        value: 2,
        options: [
          { value: 2, label: "Cube (8 chambers)" },
          { value: 3, label: "Diamond network of cubes" },
          { value: 4, label: "Planet lattice (a ball of cubes)" },
        ],
      },
      {
        id: "einsteinSize",
        label: "level 9: outer radius einsteinSize (his #einstein-size)",
        min: 1,
        max: 1000,
        step: 1,
        value: 10,
        options: [
          { value: 1, label: "Core only" },
          { value: 10, label: "10 × core" },
          { value: 100, label: "100 × core" },
          { value: 1000, label: "1,000 × core" },
        ],
      },
      {
        id: "hold",
        label: "holding stress: hold",
        min: 0,
        max: 1,
        step: 1,
        value: 0,
        options: [
          { value: 0, label: "At relativity’s limit (stress = energy density)" },
          { value: 1, label: "Half the limit" },
        ],
      },
      {
        id: "size",
        label: "well size",
        min: 1,
        max: 10,
        step: 9,
        value: 1,
        options: [
          { value: 1, label: "Held ball only" },
          { value: 10, label: "Ball + held mantle to 10×" },
        ],
      },
      { id: "layers", label: "rings per stack (his #stack-layers)", min: 1, max: 40, step: 1, value: 10 },
      {
        id: "step",
        label: "each ring slides at step (his #stack-step)",
        min: 0.1,
        max: 0.5,
        step: 0.1,
        value: 0.3,
        options: [
          { value: 0.1, label: "0.1c" },
          { value: 0.2, label: "0.2c" },
          { value: 0.3, label: "0.3c" },
          { value: 0.5, label: "0.5c" },
        ],
      },
      {
        id: "turn",
        label: "turn the stacks on two axes (his #stack-turn)",
        min: 0,
        max: 0.99,
        step: 0.01,
        value: 0,
        options: [
          { value: 0, label: "Off" },
          { value: 0.1, label: "0.1c" },
          { value: 0.3, label: "0.3c" },
          { value: 0.6, label: "0.6c" },
          { value: 0.9, label: "0.9c" },
          { value: 0.99, label: "0.99c" },
        ],
      },
      {
        id: "frame",
        label: "frame",
        min: 0,
        max: 1,
        step: 1,
        value: 0,
        options: opts("Cavity and ring stacks", "Whole held ball"),
      },
    ],
    dims: 3,
    animate: true,
    axes: unitBox(),
    note: `The Level 9 picture shows 36 of its rings, and the stacks' drawn radii are spread out (his laneTracks and stackTracks). ${SCENE_NOTE}`,
    his: SCENE_HIS,
    series: (get, p, t) => sceneSeries(get, p, t),
  },
  {
    id: "toolkit-base-chamber-scene",
    title: "The base Time Chamber: Core Magnet, Orbit Magnets, Mass Spheres breathing in sync",
    topics: ["breathing-chamber", "temporal-charge", "magnetic-sources", "field-interference"],
    source: { file: VIEWER, lines: [120, 123] },
    calls: `cfg = {...fieldLab.configuration(1, β, false, 'all'), pattern: 'sync'} (viewer.js:123, the toolkit's base chamber; light picks the card's highlighted part; detail sets the field's sample density); coils, wave rings and glow by his paintChargeChamber(list, f); ${SCENE_CALLS.replace("tesla,", "tesla,")}; field drawn by style (his view: lattice, vectors, lines, slices, well) of layer (his field button) with sampledField(f, p) and normalizer(values)`,
    params: [
      {
        id: "light",
        label: "highlight a part",
        min: 0,
        max: 3,
        step: 1,
        value: 0,
        options: opts("Whole chamber", "Core Magnet", "Orbit Magnets", "Mass Spheres"),
      },
      partStyleParam,
      layerParam(),
      sliceParam,
      teslaParam,
      betaParam,
      nearParam,
      RESOLUTION,
    ],
    dims: 3,
    animate: true,
    axes: unitBox(),
    note: `The current base chamber, built as the research archive builds it (scale s = 5, 4.61 m across, 5,050 t): a Core Magnet at the centre, three Orbit Magnets on tilted orbits, and six charged Mass Spheres in three opposite pairs, all three pairs breathing in step, ±0.25 m about 1.75 m at 50 MHz (peak 0.26c). The coils are the Core Magnet's spring to each sphere; the rings are the temporal waves it sends out, one per breath. Style and Layer draw any of its fields around it: the temporal field, gravity alone, the magnets' field energy, their interference, or the field lines. ${SCENE_NOTE}`,
    his: [
      ...SCENE_HIS,
      "paintChargeChamber",
      "paintSlices|field|element",
      "paintWell|field|element",
      "sampledField|field",
      "normalizer|field",
      "paintLines|viewState",
    ],
    series: (get, p, t) => sceneSeries(get, { ...p, level: 1, charge: 1 }, t),
  },
  {
    id: "toolkit-hyper-cube-scene",
    title: "The Hyper Time Cube: twelve base chambers on an icosahedron, breathing together",
    topics: ["hyper-time-cube", "temporal-charge"],
    source: { file: "lab/model.js", lines: [1, 1] },
    calls: `cfg = {...fieldLab.configuration(1, β, false, 'all', true), pattern: 'sync'}: twelve base chambers at the icosahedron's vertices, 7 m from the centre, the whole set sliding ±0.25 m in step with the spheres (detail sets the field's sample density); coils, wave rings and glow by his paintChargeChamber(list, f); ${SCENE_CALLS}; field drawn by style (his view: lattice, vectors, lines, slices, well) of layer (his field button) with sampledField(f, p) and normalizer(values), slice for his #slice`,
    params: [partStyleParam, layerParam(), sliceParam, teslaParam, betaParam, nearParam, RESOLUTION],
    dims: 3,
    animate: true,
    axes: unitBox(),
    note: `Twelve base Time Chambers on the corners of an icosahedron, 7 m from the centre. Every chamber's spheres breathe in step, and the chambers themselves slide in and out together (±0.25 m), so the whole cube breathes as one: this is also the Temporal Emitter's machinery. Style and Layer draw its temporal field, gravity, the magnets' field energy, their interference, or the field lines. The probe at the centre is the empty middle of the cube. ${SCENE_NOTE}`,
    his: [
      ...SCENE_HIS,
      "paintChargeChamber",
      "paintSlices|field|element",
      "paintWell|field|element",
      "sampledField|field",
      "normalizer|field",
      "paintLines|viewState",
    ],
    series: (get, p, t) => sceneSeries(get, { ...p, level: 1, charge: 1, hyper: 1 }, t),
  },
  ...FIELD_LAYERS.flatMap(layerDefs),
  {
    id: "toolkit-magnetic-field-vectors",
    title: "Magnetic field lines of the chamber magnets",
    topics: ["magnetic-sources", "field-interference", "time-chamber"],
    source: { file: VIEWER, lines: [757, 838] },
    calls:
      "his paintLines(list, f) from lab/viewer.js, run unmodified: field lines traced through temporalSources.field / fieldOf of f.instant = labReadings.sources(config, t, spin, tesla, scene, false)[0], config = configuration(level, β, source); the white moment arrows on each source",
    his: ["paintLines|viewState"],
    params: [levelParam(), betaParam, sourceParam, teslaParam],
    dims: 3,
    animate: true,
    axes: unitBox(),
    note: "His “Magnetic field lines” view: his paintLines seeds lines on each magnet (and 18 golden-angle seeds between small magnets), traces them with his midpoint stepper and draws the moments as white arrows. Each segment is drawn where he draws it, in his colour by log |B| (his legend range in the label), and consecutive segments are joined into one stroke; the heavy spheres are drawn as his view keeps them. Above Level 3 his view draws no lines (the cubes' mirrored moments cancel), and at 0 T there is no field. Plays his 9.5 s loop continuously.",
    series: (get, p, t) => {
      const c = controls(p);
      return memoLast(get, `tka-lines`, `${JSON.stringify(c)}-${p.tesla}-${frameTime(t)}`, () => {
        const f = hisFrame(get, c, frameTime(t), p.tesla);
        const segs: { a: P3; b: P3; v: Any }[] = [];
        const paint = memo(get, `tka-paint-lines-${p.tesla}`, () =>
          get<(v: Any) => (list: Any, f: Any) => Any>("his:paintLines|viewState")({
            viewState: { tesla: p.tesla },
          }),
        );
        const norm = paint({ seg: (a: P3, b: P3, v: Any) => segs.push({ a, b, v }), poly: () => {} }, f);
        const side = f.side;
        const white = (v: Any) => Array.isArray(v) && v[0] === 255 && v[1] === 255 && v[2] === 255;
        const magnets = f.stage.bodies.filter((b: Any) => b.type !== "body");
        const spheres = f.stage.bodies.filter((b: Any) => b.type === "body");
        const out: Series[] = [
          pts(
            `${LEVEL_TITLES[c.level]} · ${magnets.length} magnets · 1 unit = ${distText(side)}`,
            magnets.length ? magnets.map((b: Any) => (b.p as P3).map((v) => v / side)) : [[0, 0, 0]],
            magnets.length > 100 ? 1.5 : 4,
          ),
        ];
        // his view keeps drawing the heavy spheres under the lines
        if (spheres.length)
          out.push(
            pts(
              `${spheres.length} heavy spheres`,
              spheres.map((b: Any) => (b.p as P3).map((v) => v / side)),
              spheres.length > 100 ? 1.5 : 6,
            ),
          );
        const lines = segs.filter((s) => !white(s.v));
        const arrows = segs.filter((s) => white(s.v));
        if (!norm) {
          out[0] = {
            ...out[0],
            label: `${out[0]?.label} · ${p.tesla > 0 ? "No field lines at this scale" : "No magnetic field at 0 T"}`,
          } as Series;
          return out;
        }
        const fmt = (v: number) =>
          v >= 1e-3 ? `${get<(v: number) => string>("his:rounded")(v)} T` : `${v.toExponential(1)} T`;
        // His paintLines hands each segment mix(palettes.magnetic, .35 + .65t) (viewer.js:826); find that
        // position by running his own mix, so the engine's field-magnetic map paints his exact colour.
        const at = memo(get, "tka-magnetic-mix", () => {
          const mix = get<(stops: Any, t: number) => number[]>("his:mix");
          const stops = get<Any>("his:palettes").magnetic;
          const m = new Map<string, number>();
          for (let k = 4000; k >= 0; k--) m.set(mix(stops, k / 4000).join(), k / 4000);
          return m;
        });
        out.push(
          segLine(
            `${norm.lines} field lines · Field strength: ${fmt(norm.min)} … ${fmt(norm.max)}`,
            lines.map((s) => ({ ...s, v: Array.isArray(s.v) ? (at.get(s.v.join()) ?? Number.NaN) : s.v })),
            side,
            "field-magnetic",
            {},
            true,
          ),
        );
        if (arrows.length)
          out.push({
            ...segLine("Magnetic moments", arrows, side, "field-magnetic"),
            c: undefined,
          } as Series);
        return out;
      });
    },
  },
  {
    id: "toolkit-rider-clock",
    title: "Clock riding a heavy sphere",
    topics: ["time-chamber", "rule-1"],
    source: { file: VIEWER, lines: [169, 193] },
    calls:
      "rider = his riderMotion(source === 'magnets') from lab/viewer.js, run unmodified (96 phases of fieldLab.snapshot / velocities of temporalSources.block, the sphere's surface spin, mean fieldLab.deficit); readout lag(3600·(β ? fieldLab.deficit(β) : rider.loss)) as setup() prints it (viewer.js:270)",
    his: ["riderMotion|chargePartLevel", "lag", "rounded"],
    params: [betaParam, sourceParam],
    axes: {
      x: { label: "his rider readout", range: [0, 1] },
      y: { label: "rider speed", unit: "m/s" },
    },
    note: "His rider readout. The two lines are his rider's mean and peak speed (riderMotion), the lag is his #rider-lag text; with chamber speed set it reads his 3600·deficit(β).",
    series: (get, p) => {
      const c = controls(p);
      const magnet = c.source === "magnets";
      const rider = memo(get, `tka-rider-${magnet}`, () =>
        get<(v: Any) => (m: boolean) => Any>("his:riderMotion|chargePartLevel")({
          chargePartLevel: () => false,
        })(magnet),
      );
      const lag = get<(v: number) => string>("his:lag");
      const rounded = get<(v: number) => string>("his:rounded");
      const { L } = libs(get);
      const title = magnet ? "Clock riding an orbiting electromagnet" : "Clock riding a heavy sphere";
      const reading = lag(3600 * (c.beta ? L.deficit(c.beta) : rider.loss));
      const detail = c.beta
        ? `${rounded(100 * c.beta)}% of c`
        : `mean speed ${rounded(rider.speed)} m/s, peak ${rounded(rider.peak)} m/s`;
      return [
        xy(
          "line",
          `${title} · ${reading} · Motion lag per local hour in one chamber · ${detail}`,
          [0, 1],
          [rider.speed, rider.speed],
        ),
        xy("line", `peak ${rounded(rider.peak)} m/s`, [0, 1], [rider.peak, rider.peak], { dashed: true }),
      ] as Series[];
    },
  },
  {
    id: "toolkit-probe-wave-trace",
    title:
      "Field layers over time: gravity, magnetic field energy, magnetic interference, temporal field (temporal wave trace)",
    topics: ["wells-and-waves", "time-chamber", "magnetic-sources", "field-interference"],
    source: { file: VIEWER, lines: [2347, 2385] },
    calls:
      "data = his sampled(config, near, far, 0, 'surface', tesla, config.kind==='chamber'&&config.level===3 ? 40 : 160, spin, period) as setup() calls it (viewer.js:259); lanes = his deviation(data[probe].gravity|magnetic|overlap, t) and resolvedTotal(data[probe], t) at period·i/(512·detail) (renderWave samples 256; his steps are among these), labels mean = data[probe].<lane>.mean, clockLoss(data[probe]); config = configuration(level, β, source), near = config.near, far = his farRadius(config, near, distance)",
    his: [
      "sampled",
      "deviation|viewState|phase",
      "resolvedTotal|viewState|phase",
      "clockLoss",
      "farRadius",
      "lag",
    ],
    params: [
      levelParam(),
      {
        id: "probe",
        label: "probe (his #wave-probe)",
        min: 0,
        max: 2,
        step: 1,
        value: 1,
        options: [
          { value: 0, label: "Surface / center" },
          { value: 1, label: "Nearby clock" },
          { value: 2, label: "Distant clock" },
        ],
      },
      betaParam,
      sourceParam,
      teslaParam,
      distanceParam,
      RESOLUTION,
    ],
    axes: {
      x: { label: "time in the displayed window", sym: "t", unit: "s" },
      y: { label: "δD ÷ the lane's largest |δD| (each lane on its own scale, as his lanes)", range: [-1, 1] },
    },
    note: "His four lanes (Gravity, Magnetic field energy, Magnetic interference, Temporal field all combined) from his own sampled(), deviation() and resolvedTotal(): each lane is δD = D − D̄ at the probe, scaled to its own largest swing as his waterfall draws it; each label gives his “mean …” and “swing …”. A lane he marks “average only” or “steady” is flat.",
    series: (get, p) => {
      const c = controls(p);
      return memo(
        get,
        `tka-trace-${JSON.stringify(c)}-${p.probe}-${p.tesla}-${p.distance}-${p.detail}`,
        () => {
          const s = stage(get, c, 0, p.tesla, 0);
          const cfg = s.cfg;
          const near = cfg.near;
          const far = get<(c: Any, n: number, d: number) => number>("his:farRadius")(cfg, near, p.distance);
          const data = get<(...a: Any[]) => Any>("his:sampled")(
            cfg,
            near,
            far,
            0,
            "surface",
            p.tesla,
            cfg.kind === "chamber" && cfg.level === 3 ? 40 : 160,
            s.spin,
            s.period,
          );
          const probe = pick(["core", "near", "far"] as const, p.probe);
          const ch = data[probe];
          const bind = { viewState: { period: s.period }, phase: 0 };
          const deviation = get<(v: Any) => (ch: Any, t: number) => number>("his:deviation|viewState|phase")(
            bind,
          );
          const resolved = get<(v: Any) => (ch: Any, t: number) => number>(
            "his:resolvedTotal|viewState|phase",
          )(bind);
          const lag = get<(v: number | null) => string>("his:lag");
          const clockLoss = get<(ch: Any) => number | null>("his:clockLoss");
          const n = detailed(p, 513);
          const ts = Array.from({ length: n }, (_, i) => (s.period * i) / (n - 1));
          const lane = (
            name: string,
            delta: number[] | null,
            mean: number | null | undefined,
            sym?: "Lam",
          ) => {
            const span = delta ? Math.max(...delta) - Math.min(...delta) : null;
            const top = delta ? Math.max(...delta.map(Math.abs)) : 0;
            const tag = span ? `swing ${lag(3600 * span)}` : delta ? "steady" : "average only";
            return xy(
              "line",
              `${name}${mean != null ? ` · mean ${lag(3600 * mean)}` : ""} · ${tag}`,
              ts,
              delta ? delta.map((v) => (top ? v / top : 0)) : ts.map(() => 0),
              sym ? { sym } : {},
            );
          };
          const trace = (k: string) => (ch[k].delta ? ts.map((t) => deviation(ch[k], t)) : null);
          const out = [
            lane("Gravity", trace("gravity"), ch.gravity.mean),
            lane("Magnetic field energy", trace("magnetic"), ch.magnetic.mean ?? ch.magneticMean),
            lane("Magnetic interference", trace("overlap"), ch.overlap.mean ?? ch.overlapMean),
          ];
          if (ch.gravity.delta || ch.magnetic.delta || ch.overlap.delta)
            out.push(
              lane(
                "Temporal field (all combined)",
                ts.map((t) => resolved(ch, t)),
                clockLoss(ch),
                "Lam",
              ),
            );
          return out;
        },
      );
    },
  },
  {
    id: "toolkit-compare-levels-now",
    title: "Compare all eleven levels: the three probe clocks",
    topics: ["two-clocks", "ring-array", "held-structures"],
    source: { file: VIEWER, lines: [351, 383] },
    calls:
      "val = his sampled(config, config.near, his farRadius(config, config.near, distance), 0, 'surface', 1, config.kind==='chamber'&&level===3 ? 24 : 48, spin, config.period || 4/max(spin, 1e-9)) for config = configuration(level 1…11, β, 'all'); cell = clockLoss(val[probe]); wobble = (gravity.peak + magnetic.peak + overlap.peak)/2 (updateComparison, viewer.js:362-375)",
    his: ["sampled", "clockLoss", "farRadius", "lag"],
    params: [betaParam, distanceParam],
    heavy: true,
    axes: { x: { label: "level" }, y: lagAxis("lag per hour") },
    note: "His comparison table: each cell is his clockLoss of his sampled() means over the level's cycle (48 samples, 24 at level 3), with his “± wobble” as the dashed lines. The Level 3 row takes about half a second.",
    series: (get, p) =>
      memo(get, `tka-compare-${p.beta}-${p.distance}`, () => {
        const sampled = get<(...a: Any[]) => Any>("his:sampled");
        const clockLoss = get<(ch: Any) => number | null>("his:clockLoss");
        const lag = get<(v: number | null) => string>("his:lag");
        const rows = Array.from({ length: 11 }, (_, i) => {
          const c = controls({ level: i + 1, beta: p.beta });
          const cfg = config(get, c);
          const spin = libs(get).T.defaultSpin(cfg);
          const far = farRadius(get, cfg, cfg.near, p.distance);
          const val = sampled(
            cfg,
            cfg.near,
            far,
            0,
            "surface",
            1,
            cfg.kind === "chamber" && i + 1 === 3 ? 24 : 48,
            spin,
            cfg.period || 4 / Math.max(spin, 1e-9),
          );
          return ["core", "near", "far"].map((k) => {
            const ch = val[k];
            const current = clockLoss(ch);
            const wobble = ((ch.gravity.peak || 0) + (ch.magnetic.peak || 0) + (ch.overlap.peak || 0)) / 2;
            return { current, wobble };
          });
        });
        const levels = rows.map((_, i) => i + 1);
        return ["Surface / center", "Nearby", "Distant"].flatMap((name, k) => {
          const v = rows.map((r) => (r[k]?.current == null ? null : 3600 * (r[k]?.current as number)));
          const w = rows.map((r) => (r[k]?.wobble ? 3600 * (r[k]?.wobble as number) : null));
          const mean = positive(levels, v);
          const wob = positive(levels, w);
          const out = [
            xy(
              "line",
              `${name} (level 1: ${lag(v[0] ?? null)}, level 4: ${lag(v[3] ?? null)})`,
              mean.x,
              mean.y,
              {
                sym: "Lam",
              },
            ),
          ];
          if (wob.x.length)
            out.push(
              xy("line", `${name} ± wobble (level 1: ± ${lag(w[0] ?? null)})`, wob.x, wob.y, {
                dashed: true,
              }),
            );
          return out;
        });
      }),
  },
  {
    id: "toolkit-speed-sweep",
    title: "Added gravitational lag across the speed range",
    topics: ["time-chamber", "two-clocks"],
    source: { file: VIEWER, lines: [2360, 2366] },
    calls:
      "limitData = his sampled(configuration(level, limit, source), near, far, 0, 'surface', 0, 48, spin, config.period || period); base = his sampled(configuration(level, 0, source), near, far, 0, 'surface', 1, steps, spin, period), far = his farRadius(config, near, distance) (setup, viewer.js:259-266); lane = (limitData[probe].gravity.mean − base[probe].gravity.mean) · fieldLab.load(limit·j/(160·detail), source)/fieldLab.load(limit, source) (renderWave, viewer.js:2362-2365)",
    his: ["sampled", "farRadius", "lag", "rounded"],
    params: [
      levelParam(),
      {
        id: "limit",
        label: "speed limit (his #speed-limit)",
        min: 0.75,
        max: 0.999,
        step: 0.249,
        value: 0.75,
        options: [
          { value: 0.75, label: "75% of c" },
          { value: 0.999, label: "99.9% of c" },
        ],
      },
      sourceParam,
      distanceParam,
      RESOLUTION,
    ],
    heavy: true,
    axes: {
      x: { label: "chamber speed", sym: "beta", unit: "c" },
      y: {
        label: "added lag ÷ the lane's value at the limit (each lane on its own scale, as his lanes)",
        range: [0, 1],
      },
    },
    note: "His speed-sweep trace (#trace = “Chamber speed sweep”): three lanes of added gravitational lag from chamber kinetic energy, each on its own scale; each label is his “… at …c” readout.",
    series: (get, p) => {
      const c = controls({ ...p, beta: 0 });
      return memo(get, `tka-sweep-${JSON.stringify(c)}-${p.limit}-${p.distance}-${p.detail}`, () => {
        const sampled = get<(...a: Any[]) => Any>("his:sampled");
        const lag = get<(v: number) => string>("his:lag");
        const rounded = get<(v: number) => string>("his:rounded");
        const { L } = libs(get);
        const s = stage(get, c, 0, 1, 0);
        const near = s.cfg.near;
        const far = farRadius(get, s.cfg, near, p.distance);
        const base = hisClocks(get, c, s, near, far, 1).data;
        const top = config(get, { ...c, beta: p.limit });
        const limitData = sampled(top, near, far, 0, "surface", 0, 48, s.spin, top.period || s.period);
        const n = detailed(p, 161);
        const xs = Array.from({ length: n }, (_, j) => (p.limit * j) / (n - 1));
        return (["core", "near", "far"] as const).map((k, i) => {
          const maximum = limitData[k].gravity.mean - base[k].gravity.mean;
          const delta = xs.map((b) => (maximum * L.load(b, c.source)) / L.load(p.limit, c.source));
          return xy(
            "line",
            `${["Surface / center", "Nearby clock", "Distant clock"][i]}: ${lag(3600 * maximum)} at ${rounded(p.limit)}c`,
            xs,
            delta.map((v) => (maximum ? v / maximum : 0)),
          );
        });
      });
    },
  },
  {
    id: "toolkit-ticking-peaks",
    title: "Each level's highest time dilation: gravity, motion, magnetic and interference parts",
    topics: ["two-clocks", "held-structures", "magnetic-sources", "field-interference"],
    source: { file: READINGS, lines: [255, 310] },
    calls:
      "labReadings.peak(cfg, 1, temporalSources.defaultSpin(cfg), region===1, {six: configuration(6, β), seven: configuration(7, β)}).{loss, gravity, motion, magnetic, overlap} (his peak table's “What slows it”: gravity, motion, magnetic, interference) for cfg = configuration(level 1…11, β, 'all')",
    params: [
      {
        id: "region",
        label: "clock sites: region",
        min: 0,
        max: 1,
        step: 1,
        value: 0,
        options: opts("Surfaces, cavities and carried clocks", "Include dense core centers"),
      },
      betaParam,
    ],
    heavy: true,
    axes: { x: { label: "level" }, y: lagAxis("lag per distant hour at the slowest site") },
    note: "The numbers of his “Ticking clocks” table. His clock faces advance by elapsed × (1 − loss), a step typed in the viewer; the faces are not redrawn. The Level 3 search takes about 1.5 s.",
    series: (get, p) =>
      memo(get, `tka-peaks-${p.region}-${p.beta}`, () => {
        const { R, T } = libs(get);
        const hosts = hostsAt(get, p.beta);
        const peaks: Any[] = Array.from({ length: 11 }, (_, i) => {
          const cfg = config(get, controls({ level: i + 1, beta: p.beta }));
          return R.peak(cfg, 1, T.defaultSpin(cfg), p.region >= 0.5, hosts);
        });
        const levels = peaks.map((_, i) => i + 1);
        const part = (k: string) =>
          positive(
            levels,
            peaks.map((q) => (q ? 3600 * q[k] : null)),
          );
        const total = part("loss");
        return [
          xy(
            "line",
            `Slowest clock (1: “${peaks[0]?.name}” ${lagText(total.y[0])}; 11: “${peaks[10]?.name}” ${lagText(total.y[10])})`,
            total.x,
            total.y,
            { sym: "Lam" },
          ),
          ...(
            [
              ["gravity", "Gravity"],
              ["motion", "Motion"],
              ["magnetic", "Magnetic"],
              ["overlap", "Interference"],
            ] as const
          )
            .map(([k, name]) => {
              const v = part(k);
              const at1 = peaks[0] ? lagText(3600 * peaks[0][k]) : "—";
              return xy("points", `${name} part (level 1: ${at1})`, v.x, v.y, { size: 4 });
            })
            .filter((s) => s.kind === "points" && s.x.length > 0),
        ];
      }),
  },
  {
    id: "toolkit-one-clock-ledger",
    title: "One clock, from the chamber up",
    topics: ["two-clocks", "ring-array"],
    source: { file: READINGS, lines: [323, 395] },
    calls:
      "labReadings.ledger({placement, beta: β, source:'all', tesla:1, spinHz: temporalSources.defaultSpin(temporalSources.block), six, seven, galaxyConfig, einsteinConfig, stackConfig, shellConfig}).rows[i].{local, total, branch}",
    params: [
      {
        id: "placement",
        label: "clock location: placement",
        min: 0,
        max: 2,
        step: 1,
        value: 0,
        options: opts(
          "Held on a chamber’s magnet inside a planet",
          "Carried on a heavy sphere inside a planet",
          "Held at a planet’s hollow center",
        ),
      },
      betaParam,
    ],
    heavy: true,
    axes: {
      x: { label: "row of his ledger" },
      y: lagAxis("lag per hour"),
    },
    note: "Rows are in his order. Alternate paths (binary, Einstein cluster, held wells) are not added to the running total, as in his table. Negative or zero rows (interference terms) cannot sit on the log axis and are skipped. Takes about 1.4 s for the first two placements.",
    series: (get, p) =>
      memo(get, `tka-ledger-${p.placement}-${p.beta}`, () => {
        const { R, T } = libs(get);
        const cfg = (level: number) => config(get, controls({ level, beta: p.beta }));
        const result = R.ledger({
          placement: pick(["site", "rider", "cavity"], p.placement),
          beta: p.beta,
          source: "all",
          tesla: 1,
          spinHz: T.defaultSpin(T.block),
          ...hostsAt(get, p.beta),
          galaxyConfig: cfg(8),
          einsteinConfig: cfg(9),
          stackConfig: cfg(10),
          shellConfig: cfg(11),
        });
        const rows: Any[] = result.rows;
        const idx = rows.map((_, i) => i + 1);
        const main = (k: string) =>
          positive(
            idx,
            rows.map((r) => (r.branch || r.local === null ? null : 3600 * r[k])),
          );
        const branch = positive(
          idx,
          rows.map((r) => (r.branch ? 3600 * r.local : null)),
        );
        return [
          xy(
            "line",
            `Running total: this clock loses ${lagText(3600 * result.total)}`,
            main("total").x,
            main("total").y,
            { sym: "Lam" },
          ),
          xy("points", "Added by each row", main("local").x, main("local").y, { size: 5 }),
          xy("points", "Alternate paths (not added)", branch.x, branch.y, { size: 5 }),
          {
            kind: "hline",
            label: `Ordinary clock at Earth's center: ${lagText(3600 * result.earth)}`,
            y: 3600 * result.earth,
          },
          {
            kind: "hline",
            label: `…with the Sun and Earth's orbit: ${lagText(3600 * result.earthSolar)}`,
            y: 3600 * result.earthSolar,
          },
        ] as Series[];
      }),
  },
  {
    id: "toolkit-tuner",
    title: "Tune clock rates at every level",
    topics: ["ring-array", "time-ring"],
    source: { file: READINGS, lines: [398, 420] },
    calls:
      "labReadings.tuner({beta: β, source:'all', role, alternates: clockDesigns.alternatives(β, .03, planetLoss, true, 'all'), clusterInputs:{suns:1e12, hole:.01, radius:PC·2639.728456, unit:7}})[level].items[preset].loss",
    params: [
      {
        id: "role",
        label: "clock role",
        min: 0,
        max: 2,
        step: 1,
        value: 0,
        options: opts("Held surface or center", "Held just outside", "Driven clock at the selected speed"),
      },
      betaParam,
    ],
    heavy: true,
    axes: { x: { label: "level" }, y: lagAxis("lag per hour") },
    note: "One dot per arrangement his tuner tries. Arrangements he reports as not available are absent. Takes about 2.5 s.",
    series: (get, p) =>
      memo(get, `tka-tuner-${p.role}-${p.beta}`, () => {
        const { R, D } = libs(get);
        const out: Any[] = R.tuner({
          beta: p.beta,
          source: "all",
          role: pick(["held", "near", "driven"], p.role),
          alternates: alternates(get, p.beta, "all", true),
          clusterInputs: { suns: 1e12, hole: 0.01, radius: D.PC * GALAXY_PC, unit: 7 },
        });
        const names = {
          baseline: "Baseline",
          compact: "Closer / denser",
          wide: "Wider",
          alternate: "Tide-screened",
        };
        return Object.entries(names).map(([preset, name]) => {
          const rows = out.flatMap((r) => {
            const item = r.items.find((q: Any) => q.preset === preset);
            return item && item.loss > 0 ? [[r.level, 3600 * item.loss] as P3] : [];
          });
          return xy(preset === "baseline" ? "line" : "points", name, col(rows, 0), col(rows, 1), { size: 5 });
        });
      }),
  },
  {
    id: "toolkit-planet-clock-findings",
    title: "What changes the planet clock?",
    topics: ["time-ring", "ring-array"],
    source: { file: "lab/clock-designs.js", lines: [87, 130] },
    calls:
      "clockDesigns.alternatives(0, .03, fieldLab.gravity(planet, null, .82·planet.extent, 0, 0), primary===0, 'all')[i].{basePlanet, planet, surface, center}",
    params: [
      {
        id: "primary",
        label: "Level 7 primary",
        min: 0,
        max: 1,
        step: 1,
        value: 0,
        options: opts("Same-mass white dwarf", "Original radius"),
      },
    ],
    axes: {
      x: { label: "level (6 seven-planet ring, 7 twelve-ring formation)" },
      y: lagAxis("lag per hour"),
    },
    note: "The four columns of his findings table for the tide-screened layouts. His drift column is in the label.",
    series: (get, p) => {
      const items = alternates(get, 0, "all", p.primary < 0.5);
      const x = items.map((d) => d.level as number);
      const row = (name: string, k: string) =>
        xy(
          "line",
          `${name}: ${items.map((d) => lagText(3600 * d[k])).join(" → ")}`,
          x,
          items.map((d) => 3600 * d[k]),
          { sym: "Lam" },
        );
      const drift = items
        .map(
          (d) =>
            `${sig(100 * (d.nested ? d.nested.fine.drift : d.own.fine.drift))}% ${d.nested ? "nested" : "spacing"} drift`,
        )
        .join(", ");
      return [
        row("Baseline planet clock", "basePlanet"),
        row("Tide-screened planet clock", "planet"),
        row(`Alternate core surface (${drift})`, "surface"),
        row("Idealized core center", "center"),
      ];
    },
  },
  {
    id: "toolkit-beam-frequency-sweep",
    title: "Level 12 chamber beam frequency sweep, by probe and rocking",
    topics: ["hyper-time-cube", "breathing-chamber"],
    source: { file: "lab/clock-rate-sweep-data.js" },
    calls:
      "clockRateSweepData[rocking ? 'without016HzRocking' : 'readings'][i][probe].{extraLagPerHour, phaseReversedExtraLagPerHour}",
    params: [
      {
        id: "rocking",
        label: "array rocking",
        min: 0,
        max: 1,
        step: 1,
        value: 0,
        options: opts("Both axes", "0.16 Hz axis off"),
      },
      {
        id: "probe",
        label: "clock probe",
        min: 0,
        max: 1,
        step: 1,
        value: 0,
        options: [
          { value: 0, label: "Inside clock" },
          { value: 1, label: "Outside clock" },
        ],
      },
    ],
    axes: {
      x: { label: "drive frequency", sym: "f", unit: "Hz", scale: "log" },
      y: { label: "extra lag with the drive on (signed)", sym: "Lam", unit: "s per hour" },
    },
    note: "His precomputed sweep for the research array. The bench-scale option multiplies by a rate scale worked out in clock-rate-experiments.js and is not offered here.",
    series: (get, p) => {
      const study = get<Any>("clockRateSweepData");
      const rows: Any[] = p.rocking >= 0.5 ? study.without016HzRocking : study.readings;
      const probe = p.probe >= 0.5 ? "target" : "inside";
      const x = rows.map((r) => r.frequencyHz as number);
      const at = rows.find((r) => r.frequencyHz === 0.32);
      return [
        xy(
          "points",
          "Original phase",
          x,
          rows.map((r) => r[probe].extraLagPerHour),
          { size: 4 },
        ),
        xy(
          "points",
          `Reversed phase${at ? ` (0.32 Hz: ${at[probe].phaseReversedExtraLagPerHour.toExponential(2)} s/h)` : ""}`,
          x,
          rows.map((r) => r[probe].phaseReversedExtraLagPerHour),
          { size: 4 },
        ),
        { kind: "hline", label: "no change", y: 0 },
      ];
    },
  },
  {
    id: "toolkit-slow-clock-designs",
    title: "One second on your clock per 100 reference seconds: the Level 10 held cavity",
    topics: ["held-structures", "clock-result"],
    source: { file: "lab/clock-designs.js", lines: [272, 369] },
    calls: "clockDesigns.heldStack({hold, size}).alpha for size = 1…40",
    params: [
      {
        id: "hold",
        label: "Level 10 holding stress: hold",
        min: 0,
        max: 1,
        step: 1,
        value: 0,
        options: [
          { value: 0, label: "At the modeled limit" },
          { value: 1, label: "Half the limit" },
        ],
      },
    ],
    axes: {
      x: { label: "held mantle size (× ball radius)", scale: "log" },
      y: { label: "cavity clock rate", sym: "nu", unit: "s per reference s", scale: "log" },
    },
    note: "Where the curve meets the 0.01 line is his “Level 10 · Held cavity” row (mantle 5.485× at the limit). He solves that crossing, and the other three rows, in clock-rate-experiments.js; those solved rows are not redrawn.",
    series: (get, p) => {
      const hold = pick(["limit", "half"], p.hold);
      return memo(get, `tka-slow-${hold}`, () => {
        const { D } = libs(get);
        const xs = [1, 2, 3, 4, 5, 6, 8, 10, 13, 16, 20, 25, 30, 40];
        const cavity = xs.map((size) => D.heldStack({ hold, size }).alpha as number);
        return [
          xy("line", `Held cavity clock (ball only: ${sig(cavity[0] ?? 0, 6)} s/s)`, xs, cavity, {
            sym: "nu",
          }),
          { kind: "hline", label: "target 0.01 s/s", y: 0.01 },
        ] as Series[];
      });
    },
  },
  {
    id: "toolkit-research-network-flip",
    title: "1 · The Level 3 network: does the field flip?",
    topics: ["time-cube", "wells-and-waves"],
    source: { file: "lab/temporal-research.js", lines: [23, 58] },
    calls:
      "temporalResearch.networkStudy()[i].trace.{first, second, window}, .flip, .centerMean, .centerSwing; drawn as his drawFlip draws them (viewer.js:2865): each trace minus its mean, each row scaled to its largest swing",
    heavy: true,
    slowSeconds: 10,
    axes: {
      x: { label: "time", sym: "t", unit: "s" },
      y: { label: "network row (each trace minus its mean, scaled to the row's own swing, as his canvas)" },
    },
    note: "His canvas #research-flip: per network, the two central cubes' clock lag over 10 s (gold cube A, blue cube B), each minus its mean and each row scaled to its own swing, with his correlation (“flip”). His study takes about 9.4 s.",
    series: (get) => {
      const study: Any[] = memo(get, "tka-network-study", () => get<Any>("temporalResearch").networkStudy());
      const lag = get<(v: number) => string>("his:lag");
      return study.flatMap((r, i) => {
        const { first, second, window } = r.trace as { first: number[]; second: number[]; window: number };
        const mean = (v: number[]) => v.reduce((s, w) => s + w, 0) / v.length;
        const m1 = mean(first);
        const m2 = mean(second);
        const amp =
          Math.max(...first.map((v) => Math.abs(v - m1)), ...second.map((v) => Math.abs(v - m2))) || 1;
        const row = study.length - 1 - i;
        const x = first.map((_, k) => (window * k) / (first.length - 1));
        const y = (v: number[], m: number) => v.map((w) => row + (0.4 * (w - m)) / amp);
        return [
          xy(
            "line",
            `${r.name.replace(/ \(.*\)/, "")}: cube A · flip ${r.flip > 0 ? "+" : ""}${r.flip.toFixed(2)} · center clock ${lag(3600 * r.centerMean)} ± ${lag(3600 * r.centerSwing)}`,
            x,
            y(first, m1),
          ),
          xy("line", `${r.name.replace(/ \(.*\)/, "")}: cube B`, x, y(second, m2), { dashed: true }),
        ];
      });
    },
  },
  {
    id: "toolkit-research-planet-of-cubes",
    title: "2 · A planet of breathing cubes: is a steady model hiding waves?",
    topics: ["time-planet", "wells-and-waves"],
    source: { file: "lab/temporal-research.js", lines: [77, 99] },
    calls:
      "temporalResearch.planetStudy('flipped', [8,16,32,64]) and planetStudy('in step', [8,16,32,64]): .radius, .mean, .swing",
    axes: {
      x: { label: "lattice radius", sym: "r", unit: "m", scale: "log" },
      y: lagAxis("cavity clock, and its wave (±)"),
    },
    note: "His eight table rows. The wave ÷ clock ratio of the largest lattice is in each wave label.",
    series: (get) =>
      memo(get, "tka-planet-study", () => {
        const X = get<Any>("temporalResearch");
        return ["flipped", "in step"].flatMap((mode) => {
          const rows: Any[] = X.planetStudy(mode, [8, 16, 32, 64]);
          const x = rows.map((r) => r.radius as number);
          const last = rows.at(-1);
          return [
            xy(
              "line",
              `Cavity clock, ${mode} (${lagText(3600 * last.mean)} at ${distText(last.radius)})`,
              x,
              rows.map((r) => 3600 * r.mean),
              { sym: "Lam" },
            ),
            xy(
              "line",
              `Cavity wave ±, ${mode} (wave ÷ clock ${(last.swing / last.mean).toExponential(1)})`,
              x,
              rows.map((r) => 3600 * r.swing),
              { dashed: true },
            ),
          ];
        });
      }),
  },
  {
    id: "toolkit-research-breathing-planet",
    title: "3 · Moving the mass itself: a breathing planet",
    topics: ["time-planet", "wells-and-waves", "rule-2"],
    source: { file: VIEWER, lines: [2844, 2850] },
    calls:
      "fieldLab.gravity({...fieldLab.configuration(4, 0), pulse, period: 86400}, {scale: 1 + pulse·cos(2π i/96)}, 0, 0, 0) for pulse = 0 and 0.01, i = 0…95 in steps of 1/detail",
    params: [RESOLUTION],
    axes: {
      x: { label: "time", sym: "t", unit: "hours" },
      y: { label: "cavity clock lag", sym: "Lam", unit: "s per hour" },
    },
    note: "The 96 samples of one day his experiment takes (1× Resolution; finer adds samples between his); the clone of his Level 4 configuration is the one written in his viewer.",
    series: (get, p) => {
      const { L } = libs(get);
      const steady = L.configuration(4, 0);
      const n = Math.max(2, Math.round(96 * (p.detail ?? 1)));
      const is = Array.from({ length: n }, (_, k) => (96 * k) / n);
      const xs = is.map((i) => (24 * i) / 96);
      return [0, 0.01].map((pulse) => {
        const c = { ...steady, pulse, period: 86400 };
        const y = is.map(
          (i) => 3600 * L.gravity(c, { scale: 1 + pulse * Math.cos((L.TAU * i) / 96) }, 0, 0, 0),
        );
        return xy(
          "line",
          pulse
            ? `Breathing ±1% per day: ${lagText(Math.min(...y))} … ${lagText(Math.max(...y))}`
            : `Steady: ${lagText(y[0])}`,
          xs,
          y,
          { sym: "Lam", dashed: !pulse },
        );
      });
    },
  },
  {
    id: "toolkit-research-orbits",
    title: "4 · Orbits: the largest waves",
    topics: ["time-pair", "wells-and-waves", "black-hole-clocks"],
    source: { file: "lab/temporal-research.js", lines: [105, 119] },
    calls: "temporalResearch.orbitStudy()[i].{e, mean, swing, peak, held}",
    axes: {
      x: { label: "eccentricity e", sym: "ecc" },
      y: { label: "clock lag", sym: "Lam", unit: "s per hour" },
    },
    note: "The four lag columns of his table for his three orbits (circular, e = 0.5, e = 0.8).",
    series: (get) => {
      const table: Any[] = get<Any>("temporalResearch").orbitStudy();
      const x = table.map((r) => r.e as number);
      const column = (name: string, k: string) =>
        xy(
          "line",
          `${name}: ${table.map((r) => lagText(3600 * r[k])).join(" | ")}`,
          x,
          table.map((r) => 3600 * r[k]),
          k === "mean" ? { sym: "Lam" } : {},
        );
      return [
        column("Mean lag", "mean"),
        column("Wave (±)", "swing"),
        column("Peak rate", "peak"),
        column("Held at the closest point", "held"),
      ];
    },
  },
];

// --- The map: every demo of levels 1-11 and the shared viewer ---------------------------------
interface Entry {
  shows: string;
  live: string;
  differences: Difference[];
  sources: string[];
  plots: string[];
  reason?: string;
}
const tk = (id: string, title: string, where: string, e: Entry): Visual => ({
  id: `toolkit-${id}`,
  kind: "toolkit",
  title,
  where,
  shows: e.shows,
  ...(e.plots.length ? { live: e.live, differences: e.differences } : {}),
  sources: e.sources,
  plots: e.plots,
  status: e.plots.length ? "live" : "not-converted",
  ...(e.reason ? { reason: e.reason } : {}),
});
const C = (text: string): Difference => ({ severity: "cosmetic", text });
const M = (text: string): Difference => ({ severity: "missing-feature", text });

const STAGE_SHOWS =
  "Canvas #field in metres under a perspective camera (drag, zoom), by default in the “Warped lattice” view of the “Temporal field” layer with a min/max legend; probe markers “Highest time dilation”, “Surface / center clock”, “Nearby clock”, “Distant clock”; scope note; play button and time slider (“0 s / 2 s”), one loop per 9.5 s. Controls: level, chamber speed (0–75% of c, ramp, limit, apply-to), magnet pole field, magnet precession, nearby probe radius, far probe distance and presets, view, field layer, slice, open component, fit view / look down. Beside it the rider clock and the three clock cards.";
const STAGE_LIVE =
  "3D box with his body positions as dots, his guide curves dashed, his default view (the warped lattice of the temporal field from his own paintLattice, segments coloured by his normalized value, his legend range in the label), and his probe markers inside the box: surface / center, nearby and “Highest time dilation” (labReadings.peak / peakPosition), labelled with his clock-card headlines (his sampled(), deviation() and join() at the frame's time); the distant clock's headline is in the nearby label. Plays his 9.5 s loop over the same window. Controls: level (his option text), chamber speed β, apply-to, magnet pole field, nearby probe radius, far probe distance (his range).";
const STAGE_DIFFS: Difference[] = [
  C(
    "Axes are x, y, z divided by the viewer's half-width for the level (the unit in metres is printed in the first body label); his canvas has no axes.",
  ),
  C(
    "Spheres and planets are dots of fixed size per type; his are spheres sized by their radius. Magnets are his cylinders along their axis (at least a sliver wide, as his are at least 2.4 px) while 64 or fewer are shown, dots beyond. Lattice segments have one width; his widen and brighten with the value.",
  ),
  M(
    "The distant clock lies outside the box: its marker is missing and only its reading shows (in the nearby label).",
  ),
  M(
    "Missing controls: ramp speed and speed limit, magnet precession (Hz), view, field layer, slice, open component / open one chamber, fit view, look down, play / pause and the time slider (the plot always plays), click-to-place probe bearing (bearing 0), the far-probe presets. The other views and layers are their own plots (the toolkit-layer-* plots).",
  ),
  M("Level choice covers 1-11; his select also lists 12-15 (drawn by the tkb plots)."),
  M(
    "Scope note, map note, design note and the legend's colour bar are not shown; the legend title and range, the loop window and the unit are in labels.",
  ),
  M(
    "The clock cards' other lines (location, swings, vs baseline, % of Earth, breakdown) are not on this plot; see the three-clock entry.",
  ),
];
const notStage = (d: Difference) => !d.text.startsWith("Level choice");
const SCENE_SOURCES = [
  "lab/lab-readings.js:110 frame(c, time): bodies and tracks",
  "lab/model.js:239 snapshot(config, phase)",
  "lab/model.js:399 samplePoints (probe positions)",
  "lab/viewer.js:197 sampled, :454 deviation (his clocks, run unmodified via his-source)",
  "lab/viewer.js:660 paintLattice (his default view, run unmodified via his-source)",
  "lab/lab-readings.js:255 peak, peakPosition (highest time dilation marker)",
  "lab/viewer.js:2247 renderMap, :623 frameState (the calls reproduced)",
];
const level = (
  n: number,
  slug: string,
  shows: string,
  live: string,
  extra: Difference[],
  sources: string[],
  reason?: string,
): Visual =>
  tk(
    `tk-level-${String(n).padStart(2, "0")}-${slug}`,
    LEVEL_TITLES[n] as string,
    `${TM}:${n <= 4 ? 38 : n <= 8 ? 39 : 40}`,
    {
      shows: `${shows} ${STAGE_SHOWS}`,
      live: `${live} ${STAGE_LIVE}`,
      differences: [
        ...extra,
        ...(n === 1 ? [] : [C(`The plot opens at level 1, his page-load default; choose level ${n}.`)]),
        ...STAGE_DIFFS,
      ],
      sources: [...sources, ...SCENE_SOURCES],
      plots: n >= 9 ? ["toolkit-level-scene", "toolkit-held-structure-scene"] : ["toolkit-level-scene"],
      ...(reason ? { reason } : {}),
    },
  );
const variant = (
  id: string,
  title: string,
  where: string,
  shows: string,
  live: string,
  set: string,
  extra: Difference[],
  sources: string[],
  plots: string[] = [],
  reason?: string,
): Visual =>
  tk(id, title, where, {
    shows: `${shows} Otherwise the same stage as its level: ${STAGE_SHOWS}`,
    live: `${live} ${STAGE_LIVE.replace(/Controls: level .*$/, "Controls: level and his seven variant selects (his option text).")}`,
    differences: [
      C(`The plot opens on his page-load defaults (level 1, every variant select at its default); ${set}`),
      C(
        "All seven variant selects are always visible; his page shows each only at its own level (and ?original=1 is a URL flag, not a control).",
      ),
      M(
        "This plot has no chamber speed, apply-to, pole field or probe controls (his defaults are used: 0, all, 1 T, default radii); they are on the level plot.",
      ),
      ...extra,
      ...STAGE_DIFFS.filter(notStage),
    ],
    sources: [...sources, ...SCENE_SOURCES],
    plots: ["toolkit-level-variant-scene", ...plots],
    ...(reason ? { reason } : {}),
  });
const FIELD_SOURCES = [
  "lab/lab-readings.js:147 layers(c, scene, sets, p): gravity, magnetic, overlap, total, stacks",
  "lab/viewer.js:643 overlapDensity (his interference map, run unmodified via his-source)",
  "lab/viewer.js:606 normalizer, :657 sampledField, :660 paintLattice, :693 paintWell, :731 paintSlices, :719 marching (run unmodified via his-source)",
];
const FIELD_LIVE =
  "On the level scene (Style and Layer choices; the old per-layer plot ids still open the same views): four views per layer from his own paint functions, run unmodified (his-source) with that layer selected: warped lattice (paintLattice), clock-rate well (paintWell, the surface at his node depths, −0.6 × view × his normalized value), contour slices on his three planes (paintSlices with his marching squares at his cuts, his default “Three planes”) and one plane flat as a heat map of his normalized value with contour lines at his cuts. Each label carries his legend title and range (“Temporal drag (log scale)”, “Interference energy · opposed ← → aligned” in J/m³, “Stacks’ own lag (log scale)”). Interference is drawn on his magenta (adds energy) / green (removes it) map, symmetric about zero. All play his 9.5 s loop. Controls: level (all 11, his option text), chamber speed β, apply-to, magnet pole field, map clocks (levels 10-11), slice (his options).";
const FIELD_DIFFS: Difference[] = [
  C(
    "Each layer uses his own palette (viewer.js:585-592; interference his magenta-green); line widths and opacity do not follow the value.",
  ),
  C("x, y, z are divided by the viewer's half-width; his canvas has no axes."),
  C(
    "His view menu and field buttons are the level scene's Style and Layer choices; the old per-layer plot ids still open each view on its own.",
  ),
  M("Bodies, guide curves and probe markers are not drawn on the layer plots (they are on the level scene)."),
  M("The legend's colour bar is not drawn; its title and range are in the label."),
  C("The flat heat map keeps the plot panel's aspect, so his square plane can show as a rectangle."),
  C(
    "His perspective camera frames the scene closer than our axes (which span his whole view half-width), so the same lines and wells look larger on his canvas.",
  ),
  M(
    "Missing controls: magnet precession, probes, open component, fit view / look down, play / pause and the time slider.",
  ),
];
const layerEntry = (
  id: string,
  title: string,
  line: number,
  shows: string,
  sources: string[],
  extra: Difference[] = [],
): Visual =>
  tk(`tk-layer-${id}`, `Field layer: ${title}`, `${TM}:${line}`, {
    shows: `Button “${title}”: ${shows} It recolors whichever of the four views is open (default warped lattice) and its legend.`,
    live: FIELD_LIVE,
    differences: [...extra, ...FIELD_DIFFS],
    sources: [...sources, ...FIELD_SOURCES],
    plots: ["toolkit-level-scene"],
  });
const KIT_REASON =
  "The card numbers 99%, 98%, ≳ 3 × 10⁷ and ±2.5 × 10⁻¹² are text in lab/toolkit.js with no function behind them in the lab scripts; they are left out.";
const kit = (id: string, title: string, line: number, light: number, shows: string): Visual =>
  tk(`kit-${id}`, title, `lab/toolkit.js:${line}`, {
    shows: `${shows} The Level 1 viewer stage with the chamber's three sphere pairs breathing in sync (±0.25 m at 1.75 m; one breath per cycle standing for 50 MHz), the highlighted part circled in dashed gold and the others dimmed, zig-zag “springs” from the core to each sphere, two outgoing rings, the warped lattice of the temporal field, and the card text with its numbers. Rider readout “Clock riding a charged sphere · 62.59 s/h”; clocks 8.271 as/h / 5.716 as/h / 5.21e-31 s/h.`,
    live: "The level stage for his configuration clone (pattern 'sync'): the ten parts, the clearance envelope, his coils, outgoing wave rings and sphere glow (paintChargeChamber, run unmodified on a recording list), his probe markers with his card headlines, and his rider readout for the charged sphere (riderMotion with the Level 15 branch, run unmodified: 62.59 s/h, mean 0.1668c, peak 0.262c) in the first label; the lit part's dots are larger and its label says “(lit)”. Plays his 9.5 s loop over the 2 s window. Controls: light (his card names), Style and Layer (his view and field buttons: temporal field, gravity, magnetic energy, magnetic interference; lattice, vectors, field lines, slices, well, or parts only), slice, pole field, chamber speed β, nearby probe.",
    differences: [
      ...(light ? [C(`The plot opens on the Base Time Chamber card; choose this card under light.`)] : []),
      C(
        "Highlight is a larger dot and “(lit)” in the label; his is a dashed gold circle with the other parts dimmed to 22%.",
      ),
      C("“light” is a select on the plot; on his page the card you open sets it."),
      C(
        "His sphere glow is a canvas halo whose strength follows the breathing speed; here it is a translucent gold dot of that strength.",
      ),
      M("The card text and its “numbers” list are not shown."),
      ...STAGE_DIFFS.filter(notStage),
    ],
    sources: [
      "lab/toolkit.js:9-31 GROUPS (card text and view {charge:'chamber', light})",
      "lab/viewer.js:123 configuration(): {...fieldLab.configuration(1, β, false, source), pattern:'sync'}",
      "lab/viewer.js:169 riderMotion (charged-sphere branch)",
      "lab/model.js:43 chamberLocal(t, s, pattern)",
      ...SCENE_SOURCES,
    ],
    plots: ["toolkit-base-chamber-scene"],
    reason: KIT_REASON,
  });
const TABLE_DIFF = C(
  "The original is an HTML table of formatted numbers; the plot draws the same numbers as points or lines on a log axis in s per hour, with some of them repeated in the labels.",
);

export const visuals: Visual[] = [
  // Level scenes
  level(
    1,
    "chamber",
    "The building-block chamber (“Building-block chamber · 5,050 t”): six heavy spheres, the central magnet and three orbiting electromagnets, 0.45 s motion trails, and three clearance-envelope circles turning with the chamber.",
    "Ten parts and the three envelope circles.",
    [M("The 0.45 s motion trails are not drawn.")],
    ["lab/model.js:175 configuration(1, β, false, source)", "lab/model.js:69 chamberFrame"],
  ),
  level(
    2,
    "cube",
    "Eight mirrored chambers at the corners of a cube: 48 spheres, 8 central magnets, 24 electromagnets, with 0.45 s trails; parts are clickable as “Chamber 1-8”.",
    "The 80 parts.",
    [M("The 0.45 s motion trails are not drawn.")],
    ["lab/model.js:175 configuration(2, …)"],
  ),
  level(
    3,
    "network",
    "56 cubes on a diamond lattice (2,688 spheres, 448 central magnets, 1,344 electromagnets) with a dot at each cube center; controls for the network layout and size.",
    "The 4,480 parts as small dots.",
    [
      M("His cube-center dots (means of chamber centers, viewer.js:972) are not drawn."),
      C("The network layout and size selects are on the variant plot, not this one."),
    ],
    ["lab/model.js:175 configuration(3, …) with fieldLab.network"],
    "His cube-center dots are a mean of chamber centers typed inline in addBodies (viewer.js:972) and are left out.",
  ),
  level(
    4,
    "planet-lattice",
    "The planet lattice as a translucent sphere with circles at its surface and inner cavity wall on three planes, and a schematic equatorial cut of the diamond lattice whose nodes swell with the breathing; all three clock readings steady (3.453 µs/h / 2.308 µs/h / 594.5 fs/h).",
    "The surface and cavity-wall circles on three planes; no bodies (his model has none at this level).",
    [
      M("His schematic lattice cut is not drawn."),
      C("The translucent sphere is not drawn (the surface circles are)."),
      C("The planet-pulse select is on the variant plot."),
    ],
    ["lab/model.js:175 configuration(4, …): extent, bands"],
    "His equatorial diamond cut (planetLattice, viewer.js:854) is a schematic with spacing R/7 chosen for the drawing, not lattice positions from the model, and is left out.",
  ),
  level(
    5,
    "binary",
    "Two planet lattices on a shared orbit circle of radius 30,000 km, period 14.63 h; the surface clock rides lattice A; extra control “Binary reference” (stand on lattice A / hold at barycenter).",
    "Two planets and the orbit circle.",
    [M("The “Binary reference” select is missing (always “Stand on lattice A”).")],
    ["lab/model.js:175 configuration(5, …)"],
  ),
  level(
    6,
    "planet-ring",
    "Seven planets around a central mass on a 300,000 km orbit circle; the window is one seventh of an orbit (4.646 h); design controls for the layout.",
    "Central mass, seven planets and the orbit circle.",
    [C("The layout select is on the variant plot.")],
    ["lab/model.js:175 configuration(6, …)"],
  ),
  level(
    7,
    "ring-formation",
    "Twelve Level 6 rings around a main central mass with the orbit circle; the window is one twelfth of an orbit (105.3 days).",
    "Central mass, twelve rings and the orbit circle.",
    [C("The layout and primary selects are on the variant plot.")],
    ["lab/model.js:175 configuration(7, …)"],
  ),
  level(
    8,
    "galactic-formation",
    "The hollow galaxy: 24 tracer formations on 12 tilted circular orbit curves around a central cavity; controls for the model (hollow galaxy / black hole), orbiting unit, galactic radius and two fit buttons; a design note with the encounter estimate.",
    "24 formations with the 12 orbits as dotted curves.",
    [
      C("Orbit curves are drawn as rows of dots, not lines."),
      M(
        "Missing controls: orbiting unit, galactic radius, “Fit sparse radius”, “Use the planet cluster” (his defaults, radius 2,639.73 pc and unit 7, are used); the model select is on the variant plot.",
      ),
    ],
    [
      "lab/lab-readings.js:17 galaxy('cluster', {suns:1e12, hole:.01, radius, unit:7}, β, source)",
      "lab/lab-readings.js:94 clusterTracks",
      "lab/lab-readings.js:158 levelEightProbes",
    ],
    "His encounter note is text built in the viewer and is not repeated.",
  ),
  level(
    9,
    "einstein-cluster",
    "The Einstein cluster of cubes: 36 of its rings (alternating gold and blue), each tilted from the one inside it, six markers per ring; controls for the orbiting unit and outer radius; a design note with ring and cube counts.",
    "216 markers with the 36 rings as dotted curves; the second plot adds his orbiting-unit and outer-radius selects.",
    [
      C("Ring curves are drawn as rows of dots in one color."),
      C(
        "On the first plot the orbiting unit and outer radius stay at his defaults (cube, 10 × core); they are on the second plot.",
      ),
    ],
    ["lab/lab-readings.js:29 einstein({size, unit})", "lab/lab-readings.js:37 laneTracks"],
    "His design note (ring and cube counts) is text assembled in the viewer from cfg.model and is not repeated.",
  ),
  level(
    10,
    "held-well-ring-stack",
    "A held ball of the planet lattice with two mirrored coaxial stacks of ten counter-rotating rings in its cavity (88 markers, rings colored by direction and brighter when faster), circles at the cavity wall, a shaded ball, and seven stack controls.",
    "88 markers, the 20 rings as dotted curves in two groups by direction, and the cavity-wall circles; the second plot adds his stack selects with his options.",
    [
      C("Ring curves are rows of dots."),
      M("Ring brightness by speed and the shaded ball are not drawn."),
      C(
        "On the first plot the stack controls stay at his defaults; they are on the second plot (map clocks on the field plots).",
      ),
    ],
    [
      "lab/lab-readings.js:52 stackWell({…, layout:'coaxial'})",
      "lab/lab-readings.js:61 stackTracks",
      "lab/clock-designs.js:272 heldStack",
    ],
    "His long design note is text assembled in the viewer.",
  ),
  level(
    11,
    "held-well-stability-shell",
    "The same held well with the stability shell: three mirrored pairs of stacks in the X–Y, Y–Z and Z–X planes (60 rings, 264 markers), with the same circles and controls as Level 10.",
    "264 markers, the 60 rings as dotted curves in two groups by direction, and the cavity-wall circles; the second plot adds his stack selects.",
    [
      C("Ring curves are rows of dots."),
      M("Ring brightness by speed and the shaded ball are not drawn."),
      C("On the first plot the stack controls stay at his defaults; they are on the second plot."),
    ],
    ["lab/lab-readings.js:52 stackWell({…, layout:'shell'})", "lab/lab-readings.js:61 stackTracks"],
    "His long design note is text assembled in the viewer.",
  ),
  // Scene variants
  variant(
    "tk-level-01-archive-chamber",
    "Archive chamber · 40.4 kg (?original=1)",
    `${VIEWER}:15`,
    "With ?original=1 in the URL, Level 1 shows the original 40.4 kg research chamber at its own scale (extent 0.46 m, 1 s window; clocks 3.42e-22 / 2.19e-22 / 4.17e-36 s/h).",
    "The archive chamber's ten parts and envelope.",
    "choose “Archive chamber”.",
    [M("The 0.45 s motion trails are not drawn.")],
    ["lab/model.js:175 configuration(1, β, true, source)"],
  ),
  variant(
    "tk-level-03-research-network",
    "Level 3 network: Research network (48 chambers)",
    `${TM}:69`,
    "The Level 3 network select: diamond lattice with flipped sublattices (default), diamond lattice in step, or the archived six-cube research network; the size select offers 38, 56 or 116 cubes (disabled for the research network).",
    "The chosen network's parts as small dots.",
    "choose level 3 and “Research network (48 chambers)”.",
    [
      M("His cube-center dots are not drawn."),
      C("The size select stays enabled for the research network, where it has no effect on his model."),
    ],
    [
      "lab/model.js setNetwork({layout, mode, size, pulse}) (viewer.js:2818 applyNetwork)",
      "lab/model.js:175 configuration(3, …)",
    ],
  ),
  variant(
    "tk-level-04-breathing-planet",
    "Planet lattice: Breathing ±1% each day",
    `${TM}:71`,
    "The planet lattice breathing by ±1% once a day (window 86,400 s): the schematic lattice swells and shrinks, the wave probe is forced to the cavity clock, which swings ±34.5 ns/h while outside clocks do not.",
    "The surface and cavity circles with the lattice scale now in the label, and the clock headlines changing through the day.",
    "choose level 4 and “Breathing ±1% each day”.",
    [
      M(
        "His breathing lattice cut is a schematic and is not drawn, so the breathing shows only in the label and the readings.",
      ),
    ],
    [
      "lab/model.js setNetwork({pulse: .01}) → configuration(4, …).pulse, period 86,400 s",
      "lab/model.js:243 snapshot: scale = 1 + pulse·cos(2π phase)",
    ],
    ["toolkit-research-breathing-planet"],
    "His schematic lattice drawing that swells with the breathing is not model output and is left out.",
  ),
  variant(
    "tk-level-06-tide-screened",
    "Layout: Tide-screened rings (Level 6)",
    `${TM}:74`,
    "The alternate seven-planet ring found by the tide screen (period 6,417 s, extent 1.648e8 m; core 51.96 µs/h, nearby 19.25 µs/h) with the note “The finite spacing check passed at this speed.”",
    "The alternate ring's central mass, seven planets and orbit circle.",
    "choose level 6 and “Tide-screened rings”.",
    [M("The spacing-check note is not shown.")],
    [
      "lab/clock-designs.js:87 alternatives(β, .03, planetLoss, compact, source)[0].alternate",
      "lab/viewer.js:98 alternateLayouts",
    ],
    ["toolkit-planet-clock-findings"],
  ),
  variant(
    "tk-level-07-tide-screened",
    "Layout: Tide-screened rings (Level 7)",
    `${TM}:74`,
    "The alternate twelve-ring formation (period 142,707 s; core 368 ms/h), with the Level 7 primary as a same-mass white dwarf (default) or at its original radius (core 9.109 ms/h), and the spacing-check note.",
    "The alternate formation's central mass, twelve rings and orbit circle.",
    "choose level 7 and “Tide-screened rings” (primary picks the white dwarf or the original radius).",
    [M("The spacing-check note is not shown.")],
    ["lab/clock-designs.js:87 alternatives(…)[1].alternate", "lab/viewer.js:98 alternateLayouts"],
    ["toolkit-planet-clock-findings"],
  ),
  variant(
    "tk-level-08-black-hole-comparison",
    "Level 8 model: Black-hole comparison",
    `${TM}:76`,
    "Twelve Level 7 formations on inclined test orbits around a spinning black hole (period 63.33 yr): 12 orbit guide curves, a dark horizon disk, and the clock on the orbiting core (15.61 s/h; nearby 10.4 s/h, far 1.038 s/h); note “Comparison only…”.",
    "Twelve formations, their orbits as dotted curves and the horizon as a circle in the equatorial plane.",
    "choose level 8 and “Black-hole comparison”.",
    [
      C("The horizon is a dashed circle, not a filled disk; orbit guides are rows of dots."),
      M("The “Comparison only” note is not shown."),
    ],
    [
      "lab/lab-readings.js:17 galaxy('kerr', {}, β, source) → levelEight.setup({rider: β, source})",
      "lab/level8-model.js centers(model, t), readings(model, 0)",
      "lab/lab-readings.js:158 levelEightProbes",
    ],
  ),
  // Views
  tk("tk-view-lattice", "View: Warped lattice", `${TM}:212`, {
    shows:
      "Default view of the stage: a 3D grid of (n+1)³ nodes over ±0.66 of the view (n = 8; 6 at level 3; 16 for clusters), each node pulled toward slower clocks and each segment colored by the chosen field layer, with the bodies, probes and a min/max legend.",
    live: `His paintLattice run unmodified for each layer (and under every level scene for the temporal field). ${FIELD_LIVE}`,
    differences: FIELD_DIFFS,
    sources: ["lab/viewer.js:660 paintLattice", ...FIELD_SOURCES],
    plots: ["toolkit-level-scene"],
  }),
  tk("tk-view-well", "View: Clock-rate well", `${TM}:212`, {
    shows:
      "The chosen layer in the orbital plane as a surface that dips where clocks run slow (depth −0.6·view × normalized value), 37×37 nodes (27 at level 3, 73 clusters, 57 stacks), with the bodies and probes lifted onto it and a min/max legend.",
    live: `His paintWell run unmodified for each layer; the surface is his own height function at his nodes. ${FIELD_LIVE}`,
    differences: [
      M("Bodies and probes are not lifted onto the surface (they are not drawn on the layer plots)."),
      ...FIELD_DIFFS,
    ],
    sources: ["lab/viewer.js:693 paintWell", ...FIELD_SOURCES],
    plots: ["toolkit-level-scene"],
  }),
  tk("tk-view-slices", "View: Contour slices", `${TM}:212`, {
    shows:
      "Contour lines of the chosen layer at ten fixed normalized levels on the orbital plane and the two vertical planes together in 3D (slice control: three planes / orbital plane / vertical X–Z / vertical Y–Z), with bodies, probes and legend.",
    live: `His paintSlices run unmodified for each layer, every contour segment where he draws it, on his default three planes; the slice select has his four options. The flat heat map plots add one plane with contours at his cuts. ${FIELD_LIVE}`,
    differences: [
      C("The flat heat map of one plane is an extra form of the same slice, with contours at his cuts."),
      ...FIELD_DIFFS,
    ],
    sources: ["lab/viewer.js:731 paintSlices", "lab/viewer.js:719 marching", ...FIELD_SOURCES],
    plots: ["toolkit-level-scene"],
  }),
  tk("tk-view-lines", "View: Magnetic field lines", `${TM}:212`, {
    shows:
      "Field lines of the chamber magnets at levels 1-3 (58 lines at level 1, 146 at level 2, 96 at level 3), seeded on each magnet, colored by log |B|, with white arrows for the magnetic moments and a legend in tesla; levels 4 and up show the note “No field lines at this scale…”, and 0 T shows “No magnetic field at 0 T.”",
    live: "His paintLines run unmodified (his-source): his seeds on each magnet and the 18 golden-angle seeds, his midpoint tracer through temporalSources.field / fieldOf, his stop rules, every segment where he draws it in his colour (his mix over his magnetic palette), joined into strokes, his white moment arrows and the heavy spheres; his legend “Field strength” range in tesla in the label. Levels 4-11 and 0 T draw no lines, as his view. Plays his 9.5 s loop continuously. Controls: level (all 11), chamber speed β, apply-to, magnet pole field.",
    differences: [
      C(
        "Line widths and opacity do not follow |B| (the colour does, his mix of his magnetic palette); x, y, z are divided by the view's half-width.",
      ),
      C("His segments are joined into continuous strokes where one starts at the last one's end."),
      M("Above Level 3 and at 0 T the label gives a short note, not his full map note."),
      M("The probes, orbit guides and legend colour bar are not drawn."),
      M("Missing controls: precession, probes, play / pause, time slider."),
    ],
    sources: [
      "lab/viewer.js:757 paintLines (run unmodified via his-source)",
      "lab/temporal-sources.js:245 field(set, x, retarded)",
      "lab/temporal-sources.js:65 fieldOf(src, x)",
    ],
    plots: ["toolkit-magnetic-field-vectors"],
  }),
  // Field layers
  layerEntry(
    "both",
    "Temporal field",
    216,
    "gravity joined with the magnetic terms, the combined clock lag (default layer).",
    [],
  ),
  layerEntry("gravity", "Gravity", 217, "the gravitational clock lag alone.", [
    "lab/lab-readings.js:124 gravity(c, scene, p)",
    "lab/model.js:291 gravity",
  ]),
  layerEntry(
    "magnetic",
    "Magnetic energy",
    218,
    "the clock lag from each magnet's own field energy (above level 3: each chamber's local field energy carried with the matter).",
    ["lab/temporal-sources.js:227 terms(set, scene, p).magnetic"],
  ),
  layerEntry(
    "overlap",
    "Magnetic interference",
    219,
    "where the magnets' fields cross, as a signed energy density B₁·B₂/μ₀ in J/m³ (magenta positive, green negative; ±4.229 J/m³ at level 1).",
    ["lab/viewer.js:643 overlapDensity(f, x) = Σ pairs B₁·B₂/μ₀"],
  ),
  layerEntry(
    "stacks",
    "Ring stacks’ own field",
    220,
    "the ring stacks' own clock-rate field, offered at levels 10 and 11 only.",
    ["lab/lab-readings.js:80 stackField(scene, p)"],
    [
      C(
        "The stacks plots open at level 10, the first level where his button exists (it is hidden at his page-load level 1); below level 10 they draw nothing, as his button is unavailable there.",
      ),
    ],
  ),
  // Shared controls
  tk("tk-chamber-speed", "Chamber speed", `${TM}:54`, {
    shows:
      "Slider 0–75% of c (output “Baseline” / “30% of c”), “Ramp speed” (16 s ease to 0.75c or 0.999c) and “Apply speed to” (all / magnets / spheres). Raising it adds mass-energy to the chambers, so every reading on the page changes: rider clock “165.8 s/h” at 0.3c, the three clocks, tables and the speed-sweep trace.",
    live: "The β and apply-to controls on the stage plot change the configuration the same way (configuration(level, β, source)), moving the bodies (driven snapshot at chamber levels) and his clock headlines; the rider plot gives his 3600·deficit(β) readout; the speed-sweep plot draws his added-lag lanes up to the limit.",
    differences: [
      M("No “Ramp speed” button; the speed limit is a select only on the speed-sweep plot."),
      M("No “Baseline / 30% of c” output and no “vs baseline” lines on the clocks."),
    ],
    sources: [
      "lab/model.js:22 load(β, source)",
      "lab/model.js:21 deficit(β)",
      "lab/model.js:175 configuration(level, β, false, source)",
      "lab/viewer.js:148 readState",
    ],
    plots: ["toolkit-level-scene", "toolkit-rider-clock", "toolkit-speed-sweep"],
    reason:
      "The 16 s speed ramp (toggleRamp, viewer.js:2709) is an easing typed in the viewer and is left out.",
  }),
  tk("tk-probe-clocks", "Probe clocks", `${TM}:63`, {
    shows:
      "“Nearby probe radius” slider 0–100 (output e.g. “2.4 m”, “12 m” at 50), “Far probe in light-days” number input (1e-9 … 3.6525e10, default 1) with presets (1 light-day, 1 light-month, 1 light-year, 10 years, below 1% of Earth), and click-to-place on the orbital plane; the nearby and distant markers move and their clock cards update.",
    live: "The near (0–100) and distance (1e-9 … 3.6525e10 light-days) controls on the stage plot place the same two probes through his own nearRadius and farRadius, and the labels give each probe's radius and his card headline.",
    differences: [
      M("No presets."),
      M("No click-to-place (bearing fixed at 0)."),
      M("The distant marker is outside the box, so only its reading shows."),
    ],
    sources: [
      "lab/viewer.js:76 nearRadius, :79 farRadius (run unmodified via his-source)",
      "lab/model.js:399 samplePoints",
      "lab/viewer.js:197 sampled",
    ],
    plots: ["toolkit-level-scene"],
    reason:
      "The preset “Below 1% of Earth” (viewer.js:2752) is a formula typed inline in a click handler and is not offered.",
  }),
  tk("tk-nested-navigation", "Open one chamber / open a nested component", `${TM}:236`, {
    shows:
      "A select “Open or focus component…”, the button “Open one chamber” and a breadcrumb: clicking a part recentres on it (level 1) or opens the lower level it is made of (“Chamber n” → level 1, “Cube n” → level 2, “Lattice n” → level 4, “Ring n” → level 6 …) in the “Local frame of the selected component”.",
    live: "The level select of the stage plot shows the same lower level.",
    differences: [
      M("No component select, button, breadcrumb or click targets: you pick the lower level yourself."),
      M("No recentring on one part of a chamber (focus)."),
      M("The scope note “Local frame of the selected component” is not shown."),
    ],
    sources: ["lab/viewer.js:924 addBodies hit targets", "lab/viewer.js:2282 openComponent"],
    plots: ["toolkit-level-scene"],
    reason: "Opening a component shows the plain lower level with no new numbers; recentring is camera work.",
  }),
  // Readout panels
  tk("tk-rider-clock", "Clock riding a heavy sphere", `${TM}:264`, {
    shows:
      "A text readout: title “Clock riding a heavy sphere” (or “…an orbiting electromagnet” when speed applies to magnets), the lag “89.66 ps/h”, and “Motion lag per local hour in one chamber · mean speed 65.29 m/s, peak 89.05 m/s”; with chamber speed set it reads 3600·deficit(β) (“165.8 s/h” at 30% of c).",
    live: "His readout from his own riderMotion (run unmodified): the title switching with apply-to, the lag, mean and peak speed in the label; the two horizontal lines are his mean and peak speed in m/s. With β set, his 3600·deficit(β) and “30% of c”. Controls: chamber speed β, apply-to.",
    differences: [
      C(
        "The original is text; the plot puts the same text in a label over two lines at his mean and peak speed.",
      ),
    ],
    sources: [
      "lab/viewer.js:169 riderMotion (run unmodified via his-source)",
      "lab/viewer.js:268-271 setup readout",
      "lab/model.js:21 deficit",
    ],
    plots: ["toolkit-rider-clock"],
  }),
  tk("tk-three-clock-readings", "Three clock readings · Lag per distant hour", `${TM}:268`, {
    shows:
      "Three cards (surface / center clock with the level's own label, nearby held clock, distant held clock), each with the lag now, the location, gravity swing and magnetic swing peak to peak, vs-baseline, percent of Earth's surface lag, and a breakdown (gravity mean, magnetic field energy mean, interference mean, magnet frequencies, orbital motion, resolved change now, modeled clock rate now, lag over the selected window). Controls: accumulation window (1 hour / 1 day / 1 year) and, at level 5, the binary reference.",
    live: "The stage plot labels the three probes with each card's headline (his sampled(), deviation() and join() at the frame's time, as renderClocks builds it); the wave-trace plot gives each probe's gravity, magnetic and interference means and swings from the same sampled(); the compare plot gives the cycle means at every level.",
    differences: [
      C("The cards are text; here the numbers are labels on three plots."),
      M(
        "Location, vs baseline, percent of Earth, magnet frequencies, orbital-motion, modeled-rate and accumulated-lag lines are missing.",
      ),
      M("Missing controls: accumulation window, binary reference."),
    ],
    sources: ["lab/viewer.js:197 sampled, :454 deviation, :462 renderClocks", "lab/level8-model.js join"],
    plots: ["toolkit-level-scene", "toolkit-probe-wave-trace", "toolkit-compare-levels-now"],
    reason:
      "The cards' other lines are text assembled inline in renderClocks (viewer.js:489-510); only the headline and the lane means and swings are drawn.",
  }),
  // Analyses dock
  tk("tk-wave-trace", "Temporal wave trace", `${TM}:296`, {
    shows:
      "A 3D waterfall on canvas #waves: four lanes over one window (Gravity, Magnetic field energy, Magnetic interference, Temporal field all combined), each mean-removed on its own vertical scale with “mean …” and “swing …” labels and a cursor at the current phase. Controls: trace (clock-rate trace / chamber speed sweep), probe (surface-center, nearby (default), distant), reset view. Notes give the window and the radiation remark.",
    live: "His lanes from his own sampled(), deviation(), resolvedTotal() and clockLoss() (run unmodified) at 513 points over the window (his 257 among them; Resolution sets it): each lane δD = D − D̄ scaled to its own largest swing, as his waterfall draws it, with his “mean …” and “swing …” / “steady” / “average only” in each label. Controls: level, probe (his options, default nearby), chamber speed β, apply-to, magnet pole field, far probe distance.",
    differences: [
      C("Lanes are overlaid on one 2D axis, each on its own scale; his are stacked in a 3D waterfall."),
      M("No cursor at the current phase (the plot does not play)."),
      M("Window and radiation notes are not shown."),
      C("Sampled twice as finely as his 256 steps, through his points."),
      C("The trace select is not offered; the speed sweep is its own plot."),
    ],
    sources: [
      "lab/viewer.js:2347 renderWave",
      "lab/viewer.js:197 sampled, :454 deviation, :458 resolvedTotal, :345 clockLoss (run unmodified via his-source)",
    ],
    plots: ["toolkit-probe-wave-trace"],
  }),
  tk("tk-speed-sweep-trace", "Added gravitational lag across the speed range", `${TM}:297`, {
    shows:
      "With trace = “Chamber speed sweep”, three lanes (surface / center, nearby clock, distant clock) of added gravitational lag against chamber speed from 0 to the limit, with a cursor at the current speed and labels such as “3.915 as/h at 0.75c”, “2.77 as/h at 0.75c”, “2.66e-31 s/h at 0.75c” at level 1.",
    live: "His three lanes: (his sampled() mean at the limit − his sampled() baseline mean) × fieldLab.load(β)/fieldLab.load(limit), β = limit·j/160 (finer with Resolution), each on its own scale as his lanes, with his “… at …c” readouts in the labels. Controls: level, speed limit (his options), apply-to, far probe distance.",
    differences: [
      C("Lanes are overlaid on one 2D axis, each on its own scale; his are stacked in a 3D waterfall."),
      M("No cursor at the current speed."),
      M("The “External power supplies the added energy” note is not shown."),
    ],
    sources: [
      "lab/viewer.js:259-266 setup (base, limitData), :2360-2366 the sweep lanes",
      "lab/viewer.js:197 sampled (run unmodified via his-source)",
      "lab/model.js:22 load(β, source)",
    ],
    plots: ["toolkit-speed-sweep"],
  }),
  tk("tk-ticking-clocks", "Ticking clocks at each level’s highest time dilation", `${TM}:307`, {
    shows:
      "Thirteen clock faces (reference, selected experiment, levels 1-11) starting at 10:08 and ticking at each level's rate at its slowest site, plus a table per level: site name, elapsed on this clock, behind the reference, lag per distant hour, steadiness (wobble), what slows it (gravity, motion, magnetic, interference). Controls: clock sites, start / reset, compare, hands, playback, jump by + advance.",
    live: "A 2D plot against level 1-11 on a log axis in s per hour: the lag per distant hour at the slowest site (line), and his “what slows it” parts (gravity, motion, magnetic, interference) as points where above zero; the level 1 and level 11 site names and the level 1 parts are in the labels. Controls: clock sites (his options), chamber speed β. Drawn on click.",
    differences: [
      M("No clock faces and no ticking."),
      M(
        "Elapsed, behind-the-reference and steadiness columns are missing; parts that are zero are not drawn (log axis).",
      ),
      M("Only two site names appear (in a label); his table names every level's site."),
      M("Missing controls: start / reset, compare, hands, playback, jump and advance."),
      TABLE_DIFF,
    ],
    sources: [
      "lab/lab-readings.js:255 peak(c, tesla, spinHz, deep, hosts)",
      "lab/viewer.js:381 updateComparison, :2470 renderTicking",
    ],
    plots: ["toolkit-ticking-peaks"],
    reason:
      "The clock faces and the elapsed / behind columns advance by elapsed × (1 − gain·loss), typed in the viewer; they are left out.",
  }),
  tk("tk-compare-all-levels", "Compare all eleven levels", `${TM}:323`, {
    shows:
      "A table of 11 rows × Surface / center, Nearby, Distant: each cell the mean lag per hour with “± wobble (share%)” or “steady”; rows are buttons that open the level. It follows chamber speed, apply-to, pole field, precession, far distance and every level-variant control.",
    live: "A 2D plot against level on a log axis in s per hour with three lines (surface / center, nearby, distant), each cell his clockLoss of his sampled() over the level's cycle (48 samples, 24 at level 3) as updateComparison calls it, and his “± wobble” as dashed lines. Controls: chamber speed β, far probe distance. Drawn on click.",
    differences: [
      M("No “(share%)” and no “steady” notes; zero wobble is simply absent."),
      M("Rows are not clickable."),
      M(
        "It does not follow apply-to, pole field, precession or the level-variant controls (his defaults are used).",
      ),
      TABLE_DIFF,
    ],
    sources: [
      "lab/viewer.js:351 updateComparison",
      "lab/viewer.js:197 sampled, :345 clockLoss (run unmodified via his-source)",
    ],
    plots: ["toolkit-compare-levels-now"],
  }),
  tk("tk-one-clock-ledger", "One clock, from the chamber up", `${TM}:332`, {
    shows:
      "A table following one clock through every level that holds it: per row what it sits inside, added lag per hour, running total per hour and a note (16 rows for the default placement; alternate paths in brackets and not added), then the sentence “This clock loses 142 ms/h. An ordinary clock at Earth's center loses 4.477 µs/h from Earth alone, or 57.78 µs/h with the Sun and Earth's orbit.” Control: clock location (on a chamber's magnet / on a heavy sphere / at a planet's hollow center).",
    live: "A 2D plot against row number on a log axis in s per hour: running total (line), added by each row (points), alternate paths (points), and two horizontal lines for the Earth-center clocks; the total is in the label. Controls: clock location (his options), chamber speed β. Drawn on click.",
    differences: [
      M("Row names and notes are not shown; rows are numbered in his order."),
      M(
        "Rows with a negative or zero entry (interference terms) are not drawn on the log axis; his table lists them.",
      ),
      M("It does not follow the layout, primary and galaxy controls (his defaults are used)."),
      TABLE_DIFF,
    ],
    sources: [
      "lab/lab-readings.js:323 ledger({placement, beta, source, tesla, spinHz, six, seven, galaxyConfig, …})",
      "lab/viewer.js:402 updatePanels",
    ],
    plots: ["toolkit-one-clock-ledger"],
  }),
  tk("tk-tuner", "Tune clock rates at every level", `${TM}:338`, {
    shows:
      "A table for levels 1-8 × arrangements (Baseline, Closer / denser, Wider, Tide-screened): lag per hour, “vs baseline ×”, clock location note, with the slowest row of each level highlighted. Control: clock (held surface or center / held just outside / driven at the selected speed).",
    live: "A 2D plot against level on a log axis in s per hour with one series per arrangement. Controls: clock role (his options), chamber speed β. Drawn on click.",
    differences: [
      M("No “vs baseline ×” column, no location notes and no highlight of the slowest row."),
      M("Arrangements he lists as “—” (not available) are absent rather than marked."),
      M(
        "It does not follow the primary and orbiting-unit controls (his defaults, white dwarf and unit 7, are used).",
      ),
      TABLE_DIFF,
    ],
    sources: [
      "lab/lab-readings.js:398 tuner({beta, source, role, alternates, clusterInputs})",
      "lab/level8-model.js tuning",
      "lab/clock-designs.js sparseRadius, cluster",
    ],
    plots: ["toolkit-tuner"],
  }),
  tk("tk-planet-clock-findings", "What changes the planet clock?", `${TM}:343`, {
    shows:
      "A two-row table (Level 6, Level 7): baseline planet clock, tide-screened planet clock, alternate core surface, idealized core center, and drift (“0.3376% spacing drift”, “1.767% nested drift”); button “Try the tide-screened rings” switches the stage to level 7 with the alternate layout. Follows the Level 7 primary control.",
    live: "A 2D plot against level (6, 7) on a log axis in s per hour with the four clock columns as lines; values and the two drifts are in the labels. Control: Level 7 primary (his options).",
    differences: [
      M("No “Try the tide-screened rings” button."),
      C("The drift column is text inside a label."),
      TABLE_DIFF,
    ],
    sources: [
      "lab/clock-designs.js:87 alternatives(0, .03, planetLoss, compact, 'all')",
      "lab/viewer.js:329 the findings rows",
    ],
    plots: ["toolkit-planet-clock-findings"],
  }),
  tk("tk-beam-frequency-sweep", "Level 12 chamber beam frequency sweep", `${TM}:352`, {
    shows:
      "A chart of signed clock lag against drive frequency on a log axis (ticks 0.02, 0.1, 1, 10, 20 Hz) with two dot series, original and reversed phase, for the selected probe; a table row per frequency (lag, reverse phase, wobble at drive frequency); setup, rate, effect and hypothesis sentences. Controls (in the Level 12 rail): array (research / bench), frequency (default 0.32 Hz), drive phase, array rocking (both axes / 0.16 Hz axis off), clock (inside / outside).",
    live: "A 2D plot of the same two dot series (s per hour, signed) against drive frequency on a log axis with a zero line; the reversed-phase value at 0.32 Hz is in the label. Controls: array rocking, clock (his options).",
    differences: [
      M("Missing controls: array (research only), frequency (nothing is highlighted) and drive phase."),
      M("The table's wobble column and the setup / rate / effect / hypothesis sentences are missing."),
      C("Axis ticks are the engine's decades, not his five labelled frequencies."),
    ],
    sources: [
      "lab/clock-rate-sweep-data.js clockRateSweepData.readings, .without016HzRocking",
      "lab/clock-rate-experiments.js:4 beamSelection, :228 drawSweep",
    ],
    plots: ["toolkit-beam-frequency-sweep"],
    reason:
      "The bench-scale array multiplies every value by rateScale = (benchMassKg/massKg)/benchLengthScale, worked out in beamSelection (clock-rate-experiments.js:8-10), and the hypothesis line is assembled there too; both are left out.",
  }),
  tk("tk-slow-clock-designs", "One second on your clock per 100 reference seconds", `${TM}:364`, {
    shows:
      "A four-row table, every row 0.01000 s/s: “Level 10 · Held cavity” (5.66 AU outer radius, 229.4 million solar masses, 5.485× mantle), “Level 10 · Top-ring rider” (13 rings at 0.305123c per layer), “Muon · 5 T ring” and “Straight coasting clock”, each with model requirements and an “open in lab” button. Control: Level 10 holding stress (limit / half).",
    live: "A 2D log-log plot of the held cavity's clock rate (clockDesigns.heldStack({hold, size}).alpha) against mantle size 1-40, with a horizontal line at the 0.01 target; the crossing is his first row. Control: holding stress (his options).",
    differences: [
      C("A curve is drawn where the original has a table of solved designs."),
      M(
        "Only the held-cavity route appears; the top-ring rider, muon ring and coasting clock rows are missing.",
      ),
      M(
        "The solved numbers (5.485× mantle, 5.66 AU, 229.4 million solar masses) are not printed; the crossing must be read off the curve.",
      ),
      M("No “Apply preset” / “Compare clock” buttons."),
    ],
    sources: [
      "lab/clock-designs.js:272 heldStack({hold, size, layers, step})",
      "lab/clock-rate-experiments.js:333 renderTargetDesigns",
    ],
    plots: ["toolkit-slow-clock-designs"],
    reason:
      "The solved designs (size = (α/0.01)^(2(1−u)/u), step = tanh(acosh(α/0.01)/13)) and the muon-ring and coasting-clock rows are formulas and constants typed inline in renderTargetDesigns (clock-rate-experiments.js:333-360); they are left out.",
  }),
  tk("tk-research-definitions", "Temporal waves v2: definitions", `${TM}:373`, {
    shows:
      "A static table of eight terms from A Mathematical Guide to Temporal Mechanics: term, definition (formula) and what it means here. No numbers are computed.",
    live: "The rectification row only: mean and peak gain against swing ratio from temporalResearch.rectification.",
    differences: [
      M("Seven of the eight rows have no plot (they are text)."),
      C("The rectification row is a curve; his row is a formula in words."),
    ],
    sources: ["time_machine.html:373-381 static table", "lab/temporal-research.js:121 rectification"],
    plots: ["rectification"],
    reason:
      "The table is text with no computation. Its rectification row is the only one with a function in the lab scripts.",
  }),
  tk("tk-research-1-network-flip", "1 · The Level 3 network: does the field flip?", `${TM}:384`, {
    shows:
      "After “Run the experiments”: a table of three networks (research, diamond in step, diamond flipped) with cubes, mass, center clock, center wave ±, cube-center clocks, spread between cubes, cube wave ± and the correlation between bonded cubes (+1.000, +1.000, −0.975); and canvas #research-flip with, per network, the mean-removed traces of the two central cubes over 10 s (gold cube A, blue cube B), each row scaled to its own swing.",
    live: "His canvas: per network a row with cube A (solid) and cube B (dashed) over 10 s, each trace minus its mean and each row scaled to its own swing as his drawFlip does, with his “flip” correlation, center clock and center wave in the label. Drawn on click (his study takes about 9.4 s).",
    differences: [
      C("Rows are offset on one axis; his canvas stacks them in separate bands."),
      M("Table columns mass, cube-center clocks, spread and cube wave are missing."),
      M("No “Run the experiments” button; the study runs when the plot is drawn."),
    ],
    sources: [
      "lab/temporal-research.js:23 networkStudy(samples=200, window=10)",
      "lab/viewer.js:2831 runResearch, :2865 drawFlip",
    ],
    plots: ["toolkit-research-network-flip"],
  }),
  tk(
    "tk-research-2-planet-of-cubes",
    "2 · A planet of breathing cubes: is a steady model hiding waves?",
    `${TM}:388`,
    {
      shows:
        "A table of eight rows (flipped and in step × four lattice radii 135.5 m … 1.084 km): radius, cubes, cavity clock, cavity wave ±, wave ÷ clock.",
      live: "A 2D log-log plot against lattice radius in metres: cavity clock (solid) and cavity wave ± (dashed) for both lattices, in s per hour; the largest lattice's values and wave ÷ clock are in the labels.",
      differences: [
        M("The cubes column is missing."),
        M("Wave ÷ clock is printed for the largest lattice only."),
        TABLE_DIFF,
      ],
      sources: ["lab/temporal-research.js:77 planetStudy(mode, [8,16,32,64])"],
      plots: ["toolkit-research-planet-of-cubes"],
    },
  ),
  tk("tk-research-3-breathing-planet", "3 · Moving the mass itself: a breathing planet", `${TM}:391`, {
    shows:
      "A two-row table (Steady; Breathing ±1% per day): cavity clock mean (3.453 µs/h), cavity wave (± 34.53 ns/h), change in mean (+5.0e-3%), peak wall speed (4.633 m/s).",
    live: "A 2D plot of the cavity clock lag (s per hour) against time over one day: the 96 samples his table is reduced from, steady (dashed) and breathing; the range is in the label.",
    differences: [
      C("The original is a table of four reduced numbers; the plot draws the 96 samples they come from."),
      M("Mean, ± wave, change in mean and wall speed are not printed (the label gives min and max)."),
    ],
    sources: [
      "lab/viewer.js:2844-2850 fieldLab.gravity on the cloned Level 4 configuration",
      "lab/model.js:291 gravity",
    ],
    plots: ["toolkit-research-breathing-planet"],
    reason:
      "His table's mean, half-swing, change in mean and wall speed are reductions typed inline in runResearch (viewer.js:2848-2849) and are left out.",
  }),
  tk("tk-research-4-orbits", "4 · Orbits: the largest waves", `${TM}:394`, {
    shows:
      "A three-row table (circular, eccentricity 0.5, eccentricity 0.8): closest / farthest distance, mean lag, wave ±, peak rate, held at the closest point; followed by a findings paragraph built from all four experiments.",
    live: "A 2D plot against eccentricity (0, 0.5, 0.8) in s per hour with four lines: mean lag, wave ±, peak rate, held at the closest point; all values are in the labels.",
    differences: [
      M("The closest / farthest distance column is missing."),
      M("The findings paragraph is not shown."),
      C("The original is a table; the plot joins its three rows with lines on a linear axis."),
    ],
    sources: ["lab/temporal-research.js:105 orbitStudy(eccentricities=[0,.5,.8])"],
    plots: ["toolkit-research-orbits"],
  }),
  // Toolkit cards on the Level 1 viewer path
  kit(
    "core-magnet",
    "Core Magnet",
    11,
    1,
    "Card “Core Magnet · The spinning magnet at the centre” (Job: volume spring; Round-wave share 99%).",
  ),
  kit(
    "orbit-magnets",
    "Orbit Magnets",
    16,
    2,
    "Card “Orbit Magnets · Three electromagnets on tilted orbits” (Count 3; Required quality factor ≳ 3 × 10⁷).",
  ),
  kit(
    "mass-spheres",
    "Mass Spheres",
    21,
    3,
    "Card “Mass Spheres · Six charged spheres in three pairs” (Pairs 3, in sync; Breath ±0.25 m at 1.75 m; Rate 50 million per second; Peak speed 0.26 c).",
  ),
  kit(
    "base-chamber",
    "Base Time Chamber",
    26,
    0,
    "Card “Base Time Chamber · The brick everything is built from” (Across 4.61 m; Mass 5,050 t; Frequency 50 MHz; Share of the best round wave 98%; Wave at 10 m ±2.5 × 10⁻¹²).",
  ),
  tk("kit-hyper-cube", "Hyper Time Cube", "lab/toolkit.js:33", {
    shows:
      "Card “Hyper Time Cube · 12 chambers on an icosahedron”: the viewer stage with twelve base chambers on the icosahedron's vertices 7 m from the centre, every chamber's spheres breathing in sync and the chambers sliding ±0.25 m in and out together, coils and outgoing rings drawn, and every field layer (temporal field, gravity, magnetic energy, magnetic interference, field lines) under the View and field buttons.",
    live: "The level stage for fieldLab.configuration(1, β, false, 'all', true) with pattern 'sync' (model.js placements: the icosahedron, radius 7 + 0.25·cos 2πt/s), his coils, wave rings and glow (paintChargeChamber), his probe markers (the centre probe is the empty middle of the cube), and the field by Style and Layer. Controls: Style, Layer, slice, pole field, chamber speed β, nearby probe.",
    differences: [
      C("His sphere glow is a canvas halo; here it is a translucent gold dot of the same strength."),
      M("The card text and its “numbers” list are not shown."),
      ...STAGE_DIFFS.filter(notStage),
    ],
    sources: [
      "lab/toolkit.js:33 GROUPS (card text and view {charge:'hyper'})",
      "lab/model.js placements(config, t): config.hyper, the icosahedron at HYPER_RADIUS 7 ± HYPER_STROKE 0.25",
      "lab/viewer.js paintChargeChamber (coils per chamber, rings centred on the cube)",
      ...SCENE_SOURCES,
    ],
    plots: ["toolkit-hyper-cube-scene"],
    reason: KIT_REASON,
  }),
];
