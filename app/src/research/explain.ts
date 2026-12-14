// "About this plot": a plain-language explanation for every research plot, assembled from what the
// app already records about it. Nothing here invents a number. The text comes from
//   - the visual map (visuals/*.ts): what the original showed, what the live plot shows, and every
//     difference between them, written per visual;
//   - the plot's own definition: its note, its axes, its sliders and options, its series, its calls;
//   - one glossary of the terms the plots use (temporal drag, clock rate, each field layer and style),
//     so a word on an axis or a button is explained the same way everywhere.
import type { Param, PlotSpec, Series } from "@/plot/contract";
import { plotDefById } from "./plots";
import { topicById } from "./registry";
import { type VisualEntry, visuals } from "./visuals";

export interface GlossaryEntry {
  /** Matched case-insensitively against axis labels, units, option and series labels. */
  match: RegExp;
  term: string;
  meaning: string;
}

/** Every field term the plots and the toolkit use, defined once. */
export const glossary: GlossaryEntry[] = [
  {
    match: /temporal drag|clock lag|\blag\b|s\/h/i,
    term: "Temporal drag",
    meaning:
      "How far a clock falls behind a clock far away, in seconds lost per hour (s/h). 0 is a normal clock; bigger means slower.",
  },
  {
    match: /deficit|δ\b/i,
    term: "Deficit δ",
    meaning:
      "The fraction of time a clock loses against a far-away clock: 1 − its clock rate. 0.01 means it loses 1% (36 s an hour); 1 would be a stopped clock.",
  },
  {
    match: /speed β|β = v\/c|v\/c/i,
    term: "Speed β",
    meaning:
      "Speed as a fraction of light's: 0.5 is half the speed of light. Moving clocks run slow by √(1 − β²).",
  },
  {
    match: /redshift|frequency ratio/i,
    term: "Redshift",
    meaning:
      "How much a signal's frequency drops climbing out of a slow-clock region: the ratio of the two clock rates.",
  },
  {
    match: /clock rate|s\/s|rate of time/i,
    term: "Clock rate",
    meaning:
      "Seconds this clock ticks for each second of a clock far away (s/s). 1 is normal, 0.5 is half speed; the Time Stasis Chamber's room runs at 0.0086.",
  },
  {
    match: /temporal field/i,
    term: "Temporal field",
    meaning:
      "The total clock slowdown at each point: gravity plus the magnets' field energy plus their interference. It is what a clock placed there would read.",
  },
  {
    match: /^gravity|gravit/i,
    term: "Gravity",
    meaning:
      "The part of the clock slowdown caused by the bodies' mass alone (the gravitational potential, Φ/c²). It dominates every other layer by many orders of magnitude.",
  },
  {
    match: /magnetic (field )?energy|magnetic energy/i,
    term: "Magnetic energy",
    meaning:
      "The clock slowdown from the energy stored in the magnets' fields. Field energy weighs E/c², so it slows clocks like mass does, just far more weakly.",
  },
  {
    match: /interference|overlap/i,
    term: "Magnetic interference",
    meaning:
      "Where two magnets' fields cross, their energy density gains a cross term B₁·B₂/μ₀. Magenta adds energy (fields aligned), green removes it (fields opposed). It is the one layer that can be negative.",
  },
  {
    match: /field lines|vector field|magnetic field\b/i,
    term: "Magnetic field lines",
    meaning:
      "The direction of the magnetic field, traced from each magnet's moment. They show how the magnets' fields connect; they are not a clock reading.",
  },
  {
    match: /wave energy/i,
    term: "Wave energy",
    meaning:
      "The temporal waves' energy averaged over a cycle: bright where the waves pile up (a focus), dark where they cancel.",
  },
  {
    match: /crest|ψ|instantaneous/i,
    term: "Wave crests",
    meaning:
      "The temporal wave at one instant: orange crests, blue troughs. Play it to watch them travel at the speed of light.",
  },
  {
    match: /warped lattice|lattice/i,
    term: "Warped lattice",
    meaning:
      "A grid bent toward slower clocks: the tighter it pinches, the more temporal drag there. Colour gives the same reading on a log scale.",
  },
  {
    match: /contour|slices?/i,
    term: "Contour slices",
    meaning: "Lines of equal clock reading on three planes through the scene, like height contours on a map.",
  },
  {
    match: /well/i,
    term: "Clock-rate well",
    meaning: "The clock reading drawn as depth: the deeper the surface dips, the slower clocks run there.",
  },
  {
    match: /change with drive|drive on|difference/i,
    term: "Change with the drive on",
    meaning:
      "The clock reading with the chambers moving minus the reading with them held still: only what the motion adds. It swings positive and negative.",
  },
  {
    match: /swing|δD|ripple/i,
    term: "Clock-rate swing",
    meaning:
      "How far the clock rate rocks above and below its average as a temporal wave passes (δD). Our waves rock it by a fraction of a percent at most.",
  },
  {
    match: /compactness|2m\/r|2M\/R/i,
    term: "Compactness 2M/R",
    meaning:
      "Twice the mass inside a radius over that radius (in G = c = 1 units). 1 is a black hole's horizon; relativity's stress limit stops a thin shell at 24/25.",
  },
  {
    match: /fill/i,
    term: "Fill",
    meaning:
      "How full of stored temporal waves the chamber is: 0 is empty (the room runs at 0.55 s/s from the structure alone), 1 is full (0.0086 s/s).",
  },
  {
    match: /\bmhz\b|frequency|\bhz\b/i,
    term: "Frequency",
    meaning:
      "How many times a second the chambers breathe. The base chamber breathes at 50 MHz; waves are blueshifted toward the room (3.28 GHz at the room wall).",
  },
  {
    match: /detail|resolution/i,
    term: "Resolution",
    meaning: "How finely his function is sampled. It changes smoothness only, never a value.",
  },
];

/** Glossary entries whose pattern matches any of the given strings, each once, in glossary order. */
export function termsIn(...texts: (string | undefined)[]): GlossaryEntry[] {
  const hay = texts.filter(Boolean).join(" • ");
  return glossary.filter((g) => g.match.test(hay));
}

export interface AxisLine {
  axis: "Horizontal" | "Vertical" | "Depth";
  label: string;
  unit?: string;
  log: boolean;
  reversed: boolean;
}

export interface ControlLine {
  label: string;
  /** "choose one of …" or "from a to b". */
  range: string;
  terms: GlossaryEntry[];
}

export interface PlotExplanation {
  title: string;
  /** What the plot shows, in sentences (visual map and the plot's own note). */
  shows: string[];
  axes: AxisLine[];
  controls: ControlLine[];
  series: string[];
  terms: GlossaryEntry[];
  differences: { severity: string; text: string }[];
  calls?: string;
  topics: { id: string; title: string }[];
  animate: boolean;
}

const visualsByPlot = (() => {
  const m = new Map<string, VisualEntry[]>();
  for (const v of visuals) for (const p of v.plots) m.set(p, [...(m.get(p) ?? []), v]);
  return m;
})();

const seriesLabel = (s: Series): string | undefined =>
  (s as { label?: string; name?: string }).label ?? (s as { name?: string }).name;

const fmt = (v: number) =>
  Math.abs(v) >= 1e4 || (Math.abs(v) < 1e-3 && v !== 0) ? v.toExponential(2) : `${+v.toPrecision(4)}`;

function controlLine(p: Param): ControlLine {
  const range = p.options?.length
    ? `choose: ${p.options.map((o) => o.label).join(" · ")}`
    : `from ${fmt(p.min)} to ${fmt(p.max)} (now ${fmt(p.value)})`;
  return { label: p.label, range, terms: termsIn(p.label, ...(p.options ?? []).map((o) => o.label)) };
}

/** Everything the app knows about a plot, as an explanation. `id` is the plot's research id. */
export function explainPlot(spec: PlotSpec | null, id = spec?.id ?? ""): PlotExplanation {
  const def = plotDefById.get(id);
  const vis = visualsByPlot.get(id) ?? [];
  const shows: string[] = [];
  for (const v of vis) {
    const text = v.live ?? v.shows;
    if (text && !shows.includes(text)) shows.push(text);
  }
  const note = spec?.note ?? def?.note;
  if (note && !shows.includes(note)) shows.push(note);
  const axesSrc = spec?.axes ?? def?.axes;
  const axes: AxisLine[] = [];
  if (axesSrc) {
    const add = (
      axis: AxisLine["axis"],
      a?: { label: string; unit?: string; scale?: string; reverse?: boolean },
    ) =>
      a && axes.push({ axis, label: a.label, unit: a.unit, log: a.scale === "log", reversed: !!a.reverse });
    add("Horizontal", axesSrc.x);
    add("Vertical", axesSrc.y);
    add("Depth", axesSrc.z);
  }
  const params = spec?.params ?? def?.params ?? [];
  const controls = params.filter((p) => !/detail|resolution/i.test(p.id)).map(controlLine);
  const series = [...new Set((spec?.series ?? []).map(seriesLabel).filter((s): s is string => !!s))];
  const terms = termsIn(
    spec?.title ?? def?.title,
    ...axes.map((a) => `${a.label} ${a.unit ?? ""}`),
    ...controls.flatMap((c) => [c.label, c.range]),
    ...series,
  );
  const topics = (def?.topics ?? [])
    .map((t) => topicById.get(t))
    .filter((t): t is NonNullable<typeof t> => !!t)
    .map((t) => ({ id: t.id, title: t.title }));
  return {
    title: spec?.title ?? def?.title ?? id,
    shows,
    axes,
    controls,
    series,
    terms,
    differences: [...new Map(vis.flatMap((v) => v.differences ?? []).map((d) => [d.text, d])).values()],
    calls: def?.calls,
    topics,
    animate: !!(spec?.animate ?? def?.animate),
  };
}
