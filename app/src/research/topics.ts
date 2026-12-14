// The topic map: Austin's material organized into one tree. Group names are organizational; topic
// titles reuse his own headings and nav chapter names. Every node says which sections of his pages
// and which files it comes from; the text itself is always cut from his pages at runtime.
import type { SourceRef } from "@/symbols/contract";
import type { TmPageName } from "./sections";

export interface SectionRef {
  page: TmPageName;
  /** index.html section id, or temporal-mechanics.html "s5" / "s5.3" / "s3.rule2" / "abstract". */
  id: string;
}

export interface Topic {
  id: string;
  title: string;
  group: string;
  /** Explainer sections first (his story), then the paper's (his math). */
  sections: SectionRef[];
  /** assets/*.gif shown in those sections (also rendered inline with the section). */
  gifs: string[];
  /** Model code and data the topic's plots and formulas come from. */
  files: SourceRef[];
  formulas: string[];
  plots: string[];
  /** research-archive paths that study this topic. */
  archive: string[];
  related: string[];
  /** time_machine.html level(s) that show it live. */
  toolkit?: number[];
}

export interface TopicGroup {
  id: string;
  title: string;
}

// The current build reads in its own order (base chamber → Hyper Time Cube → emitter → lasers →
// crystals → stasis chamber). The superseded designs (Time Cubes, the Time Planet, the orbital and
// held levels) are kept, but grouped last and labelled as earlier designs, so they never read as parts.
export const groups: TopicGroup[] = [
  { id: "foundations", title: "Foundations: clocks, drag and the temporal field" },
  { id: "rules", title: "The six rules of temporal mechanics" },
  { id: "chambers", title: "The base Time Chamber: its parts, its charge and its fields" },
  { id: "waves", title: "The Hyper Time Cube and the Temporal Emitter" },
  { id: "lasers", title: "Temporal lasers and the beam" },
  { id: "crystals", title: "Temporal crystals, the Mantle and reflectors" },
  { id: "balance", title: "Self-gravitating waves and the passenger" },
  { id: "stasis", title: "The Time Stasis Chamber, part by part" },
  { id: "results", title: "Results, budget and claims" },
  {
    id: "orbits",
    title: "Earlier designs (superseded): Time Cubes, the Time Planet, rings and held structures",
  },
];

const ix = (...ids: string[]): SectionRef[] => ids.map((id) => ({ page: "index.html", id }));
const tm = (...ids: string[]): SectionRef[] => ids.map((id) => ({ page: "temporal-mechanics.html", id }));
const f = (file: string, a?: number, b?: number): SourceRef => (a ? { file, lines: [a, b ?? a] } : { file });

type Draft = Omit<Topic, "formulas" | "plots" | "archive" | "related" | "files"> &
  Partial<Pick<Topic, "formulas" | "plots" | "archive" | "related" | "files">>;

const drafts: Draft[] = [
  // Foundations
  {
    id: "two-clocks",
    title: "Two clocks and temporal drag",
    group: "foundations",
    sections: [...ix("names"), ...tm("s1", "s2", "s2.1", "s2.2")],
    gifs: [],
    formulas: ["paper-eq1", "paper-eq2"],
    related: ["wells-and-waves", "rule-1"],
  },
  {
    id: "wells-and-waves",
    title: "Wells and waves",
    group: "foundations",
    sections: [...ix("step-8", "step-9", "step-10"), ...tm("s2.3")],
    gifs: ["temporal-well.gif", "temporal-rate-wave.gif", "04-wells-and-waves.gif"],
    formulas: ["paper-fermi"],
    related: ["two-clocks", "rule-2", "time-pair"],
  },
  {
    id: "black-hole-clocks",
    title: "One clock around a black hole",
    group: "foundations",
    sections: ix("step-7", "step-11"),
    gifs: ["03-orbital-balance.gif", "05-clock-perspectives.gif"],
    related: ["two-clocks", "time-pair"],
  },
  {
    id: "lapse-identity",
    title: "The static lapse identity",
    group: "foundations",
    sections: tm("s2.4"),
    gifs: [],
    formulas: ["paper-eq3", "paper-eq4"],
    related: ["rule-3", "rule-5", "temporal-balance"],
  },
  // Rules
  {
    id: "rule-1",
    title: "Rule 1 · Time has two dials",
    group: "rules",
    sections: [...ix("rules"), ...tm("s3", "s3.rule1")],
    gifs: [],
    formulas: ["paper-eq2"],
    related: ["two-clocks", "rule-2"],
  },
  {
    id: "rule-2",
    title: "Rule 2 · Temporal waves mostly cancel",
    group: "rules",
    sections: [...ix("rule-2"), ...tm("s3.rule2")],
    gifs: ["swing-cancels.gif"],
    formulas: ["paper-eq5", "paper-eq6"],
    related: ["rule-1", "rule-3", "wells-and-waves"],
  },
  {
    id: "rule-3",
    title: "Rule 3 · Energy digs the well",
    group: "rules",
    sections: [...ix("rule-3"), ...tm("s3.rule3")],
    gifs: ["exchange-rates.gif"],
    formulas: ["paper-eq4"],
    related: ["lapse-identity", "rule-2", "rule-5"],
  },
  {
    id: "rule-4",
    title: "Rule 4 · The proposed extra wave",
    group: "rules",
    sections: [...ix("traveling-ripple"), ...tm("s3.rule4")],
    gifs: [],
    formulas: ["paper-eq7"],
    related: ["temporal-charge", "hyper-time-cube"],
  },
  {
    id: "rule-5",
    title: "Rule 5 · Static and moving sources",
    group: "rules",
    sections: [...ix("rule-5"), ...tm("s3.rule5")],
    gifs: ["held-vs-moving.gif"],
    related: ["lapse-identity", "rule-3"],
  },
  {
    id: "rule-6",
    title: "Rule 6 · The middle is calm",
    group: "rules",
    sections: [...ix("rule-6"), ...tm("s3.rule6")],
    gifs: ["calm-room-rule.gif"],
    formulas: ["paper-eq8", "paper-eq9"],
    related: ["passenger", "stasis-core", "temporal-balance"],
  },
  // Chambers
  {
    id: "time-chamber",
    title: "The original Time Chamber (superseded by the breathing base chamber)",
    group: "orbits",
    sections: ix("step-3"),
    gifs: ["01-chamber.gif"],
    toolkit: [1],
    related: ["time-cube", "breathing-chamber", "magnetic-sources"],
  },
  {
    id: "time-cube",
    title: "Time Cubes and the Time Network",
    group: "orbits",
    sections: ix("step-4"),
    gifs: ["chamber-network.gif"],
    toolkit: [2, 3],
    related: ["time-chamber", "time-planet"],
  },
  {
    id: "time-planet",
    title: "The Time Planet",
    group: "orbits",
    sections: ix("step-5"),
    gifs: ["02-layered-lattice.gif"],
    toolkit: [4],
    related: ["time-cube", "time-pair", "planetary-lattice"],
  },
  {
    id: "breathing-chamber",
    title: "The base Time Chamber: Core Magnet, Orbit Magnets and charged Mass Spheres breathing in sync",
    group: "chambers",
    sections: [
      ...ix("step-1", "step-2", "new-base-chamber"),
      ...tm("s5", "s5.1", "s5.2", "s5.3", "s5.4", "s5.6", "s5.7"),
    ],
    gifs: ["central-magnet.gif", "outer-electromagnets.gif", "new-base-time-chamber.gif"],
    formulas: ["paper-eq12", "paper-eq13"],
    toolkit: [15],
    related: ["temporal-charge", "hyper-time-cube", "time-chamber"],
  },
  {
    id: "temporal-charge",
    title: "Temporal Charge and the Strong-Wave Law",
    group: "chambers",
    sections: [...ix("base-chamber-hurdles"), ...tm("s4", "s4.1", "s4.2", "s4.3", "s5.5", "s12")],
    gifs: [],
    formulas: ["paper-eq10", "paper-eq11", "paper-eq14"],
    toolkit: [15],
    related: ["breathing-chamber", "rule-4", "claims"],
  },
  {
    id: "magnetic-sources",
    title: "Magnetic sources and their field energy",
    group: "chambers",
    sections: [],
    gifs: [],
    related: ["field-interference", "time-chamber", "time-ring"],
  },
  {
    id: "field-interference",
    title: "Gravity, magnetism and their interference",
    group: "chambers",
    sections: [{ page: "time_machine.html", id: "notes-title" }],
    gifs: [],
    formulas: ["code-field-energy-split", "code-overlap-far", "code-em-source", "code-dipole"],
    related: ["magnetic-sources", "time-chamber"],
  },
  // Orbits
  {
    id: "time-pair",
    title: "Two planets in orbit and the falling clock",
    group: "orbits",
    sections: ix("step-6", "step-12"),
    gifs: [],
    toolkit: [5],
    related: ["time-planet", "time-ring", "wells-and-waves"],
  },
  {
    id: "time-ring",
    title: "The Time Ring",
    group: "orbits",
    sections: ix("step-13", "step-14", "step-16", "step-15"),
    gifs: ["magnetic-feedback.gif", "level-6-ring.gif", "exterior-clocks.gif"],
    toolkit: [6],
    related: ["time-pair", "planetary-lattice", "ring-array"],
  },
  {
    id: "planetary-lattice",
    title: "The Planetary Time Lattice",
    group: "orbits",
    sections: ix("step-17", "step-18", "step-19"),
    gifs: ["lattice-release.gif", "spin-wont-help.gif"],
    related: ["time-ring", "ring-array"],
  },
  {
    id: "ring-array",
    title: "The Time Ring Array and its clocks",
    group: "orbits",
    sections: ix("step-20", "step-21", "step-22", "step-23", "step-24"),
    gifs: ["level-7-formation.gif", "level-7-clocks.gif", "nested-zoom.gif", "black-hole-check.gif"],
    toolkit: [7, 8],
    related: ["time-ring", "planetary-lattice"],
  },
  {
    id: "held-structures",
    title: "Held structures: Einstein cluster, held wells",
    group: "orbits",
    sections: [],
    gifs: [],
    toolkit: [9, 10, 11],
    related: ["ring-array", "lapse-identity"],
  },
  // Waves
  {
    id: "hyper-time-cube",
    title: "The Hyper Time Cube and the Temporal Emitter",
    group: "waves",
    sections: [...ix("hyper-time-cube", "one-emitter"), ...tm("s6", "s6.1")],
    gifs: ["hyper-time-cube.gif", "hyper-time-cube-emitter.gif", "one-temporal-emitter.gif"],
    formulas: ["paper-array"],
    toolkit: [12],
    related: ["breathing-chamber", "temporal-laser", "temporal-crystal"],
  },
  // Lasers
  {
    id: "temporal-laser",
    title: "The Temporal Laser and the Temporal Beam",
    group: "lasers",
    sections: [...ix("temporal-laser", "laser-timing", "temporal-beam"), ...tm("s6.2")],
    gifs: ["temporal-laser-assembly.gif", "temporal-laser-timing.gif", "temporal-beam.gif"],
    formulas: ["paper-eq15"],
    toolkit: [12],
    related: ["hyper-time-cube", "eight-lasers"],
  },
  {
    id: "eight-lasers",
    title: "Eight Temporal Lasers",
    group: "lasers",
    sections: [...ix("mirror-laser"), ...tm("s6.3")],
    gifs: ["eight-temporal-lasers.gif"],
    toolkit: [13],
    related: ["temporal-laser", "temporal-crystal", "fill"],
  },
  // Crystals
  {
    id: "temporal-crystal",
    title: "The Temporal Crystal",
    group: "crystals",
    sections: [...ix("temporal-crystal", "crystal-resonance", "tune-crystal"), ...tm("s7", "s7.1", "s7.2")],
    gifs: [
      "temporal-crystal-assembly.gif",
      "crystal-of-hyper-time-cubes.gif",
      "temporal-crystal.gif",
      "tune-temporal-crystal.gif",
    ],
    formulas: ["paper-eq16", "paper-eq17"],
    toolkit: [13],
    related: ["eight-lasers", "temporal-reflector", "mantle-and-store", "load-bearing-crystal"],
  },
  {
    id: "temporal-reflector",
    title: "One Temporal Reflector",
    group: "crystals",
    sections: [...ix("one-reflector"), ...tm("s7.3")],
    gifs: ["temporal-reflector-one.gif"],
    formulas: ["paper-eq18"],
    related: ["temporal-crystal", "mantle-and-store", "room-wall"],
  },
  {
    id: "mantle-and-store",
    title: "The Temporal Mantle and the Temporal Reflectors",
    group: "crystals",
    sections: [...ix("sculpt", "temporal-mantle", "temporal-reflectors"), ...tm("s7.4", "s7.5", "s7.6")],
    gifs: ["temporal-sculptor.gif", "temporal-mantle.gif", "temporal-reflector.gif"],
    related: ["temporal-crystal", "temporal-reflector", "stored-waves"],
  },
  // Balance
  {
    id: "passenger",
    title: "A room for the passenger",
    group: "balance",
    sections: [...ix("passenger"), ...tm("s8", "s8.1", "s8.2", "s8.3")],
    gifs: [],
    formulas: ["paper-eq19"],
    related: ["rule-6", "stasis-core", "room-wall"],
  },
  {
    id: "temporal-balance",
    title: "Temporal Balance and the three-sevenths benchmark",
    group: "balance",
    sections: [...ix("temporal-balance", "three-sevenths"), ...tm("s9", "s9.1", "s9.2", "s9.3", "s9.4")],
    gifs: ["temporal-balance.gif", "three-sevenths.gif"],
    formulas: ["paper-eq20", "paper-eq21", "paper-eq22", "paper-eq23"],
    related: ["lapse-identity", "load-bearing-crystal", "stored-waves"],
  },
  {
    id: "load-bearing-crystal",
    title: "The load-bearing crystal",
    group: "balance",
    sections: [...ix("load-bearing-crystal"), ...tm("s10", "s10.1", "s10.2")],
    gifs: ["load-bearing-crystal.gif"],
    toolkit: [14],
    related: ["temporal-balance", "temporal-crystal", "time-stasis-chamber"],
  },
  // Stasis
  {
    id: "stasis-core",
    title: "The Stasis Core",
    group: "stasis",
    sections: ix("stasis-core"),
    gifs: ["stasis-core.gif"],
    toolkit: [14],
    related: ["rule-6", "room-wall", "time-stasis-chamber"],
  },
  {
    id: "room-wall",
    title: "The room wall and walls tuned by blueshift",
    group: "stasis",
    sections: [...ix("room-wall", "real-walls"), ...tm("s10.3", "s10.4")],
    gifs: ["room-wall.gif", "real-walls.gif", "graded-temporal-crystal.gif"],
    toolkit: [14],
    related: ["temporal-reflector", "outer-wall", "stasis-core"],
  },
  {
    id: "outer-wall",
    title: "The outer wall",
    group: "stasis",
    sections: ix("outer-wall"),
    gifs: ["outer-wall.gif"],
    toolkit: [14],
    related: ["room-wall", "stored-waves"],
  },
  {
    id: "stored-waves",
    title: "Stored waves between the walls",
    group: "stasis",
    sections: ix("stored-waves"),
    gifs: ["stored-waves.gif"],
    toolkit: [14],
    related: ["mantle-and-store", "temporal-balance", "fill"],
  },
  {
    id: "fill",
    title: "Filling with eight Temporal Lasers, and holding steady",
    group: "stasis",
    sections: [...ix("fill", "steering"), ...tm("s10.6", "s10.7")],
    gifs: ["fill-the-chamber.gif", "self-stable-or-steered.gif"],
    toolkit: [14],
    related: ["eight-lasers", "stored-waves", "time-stasis-chamber"],
  },
  {
    id: "time-stasis-chamber",
    title: "The Time Stasis Chamber, assembled",
    group: "stasis",
    sections: [...ix("calm-chamber"), ...tm("s10.5")],
    gifs: ["time-stasis-chamber.gif"],
    toolkit: [14],
    related: ["stasis-core", "room-wall", "outer-wall", "clock-result"],
  },
  // Results
  {
    id: "clock-result",
    title: "An hour outside. About half a minute inside.",
    group: "results",
    sections: [...ix("time-stasis"), ...tm("abstract", "s10.8")],
    gifs: ["calm-room-hour.gif"],
    formulas: ["paper-eq24"],
    related: ["time-stasis-chamber", "size-and-bill"],
  },
  {
    id: "size-and-bill",
    title: "The size of it, and the power bill",
    group: "results",
    sections: ix("size-and-bill"),
    gifs: [],
    related: ["time-stasis-chamber", "clock-result"],
  },
  {
    id: "claims",
    title: "What I can claim",
    group: "results",
    sections: [...ix("made-up"), ...tm("s11", "s12")],
    gifs: [],
    related: ["temporal-charge", "clock-result"],
  },
];

export const topics: Topic[] = drafts.map((d) => ({
  formulas: [],
  plots: [],
  archive: [],
  related: [],
  files: [],
  ...d,
}));

export const topicById = new Map(topics.map((t) => [t.id, t]));
export { f as sourceRef };
