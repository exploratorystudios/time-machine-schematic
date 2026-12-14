// What the app adds to each toolkit part (the toolkit owns names, text and numbers; see toolkit.ts):
// the plot that shows the part best, its other plots, where it is written up, what it does for the
// passenger's clock, and how solid its physics is. Ids are the toolkit's.

/**
 * How solid a part is:
 * - exact: accepted physics, solved exactly (general relativity, Birkhoff, phased-array optics);
 * - engineering: accepted physics, but nobody has built one that good (a 50 MHz spring with Q ≳ 3×10⁷);
 * - assumed: needs temporal charge, matter that couples to time's own ripple ~10³–10⁶× harder than
 *   ordinary matter may (Cassini bounds ordinary matter at q/m ≤ 1.8×10⁻³). See ground-truth.md §3.
 */
export type Status = "exact" | "engineering" | "assumed";

export const STATUS: Record<Status, { label: string; tone: string; meaning: string }> = {
  exact: {
    label: "Accepted physics",
    tone: "good",
    meaning: "Known physics, solved exactly. Nothing new is assumed.",
  },
  engineering: {
    label: "Accepted physics · open engineering",
    tone: "warn",
    meaning: "Known physics, but nobody has built one this good yet.",
  },
  assumed: {
    label: "Assumes temporal charge",
    tone: "assumed",
    meaning:
      "Needs temporal charge: matter that couples to time's own ripple far harder than ordinary matter is allowed to (Cassini caps ordinary matter at q/m ≤ 1.8 × 10⁻³; these parts need q/m ≈ 3 to 2,000).",
  },
};

export interface PartPlot {
  id: string;
  /** Starting values for some of the plot's controls. */
  params?: Record<string, number>;
}

export interface PartExtra {
  /** The plot that shows this part best (a 3D scene with its field layers where the part has one). */
  scene: PartPlot;
  /**
   * Its plots in story order: his explainer steps first (in his GIF order), then the toolkit's views,
   * then readouts. Each plot is listed under one part only (where it belongs), so the library shows it once.
   */
  plots: PartPlot[];
  /** Research topics that write it up. */
  topics: string[];
  /** What it does for the passenger's clock. */
  clock: string;
  status: Status;
  /** Why that status, specifically for this part. */
  statusNote: string;
  /** Key in calmChamberData.alone: its own effect on the room clock, computed live from the exact solve. */
  alone?: "wall" | "crystal" | "waves" | "outer";
}

const calm = (part: number): PartPlot => ({ id: "calm-all-profile", params: { part } });
// The base chamber's scene with one part lit. Style: 0 lattice, 1 vectors, 2 field lines, 3 slices, 4 well,
// 5 parts only. Layer: 0 gravity, 1 magnetic energy, 2 magnetic interference, 3 temporal field (both).
const chamber = (light: number, style = 0, layer = 0): PartPlot => ({
  id: "toolkit-base-chamber-scene",
  params: { light, style, layer },
});

// The organizing rule: a part shows itself, plus only the earlier pieces it physically sits in or moves
// around (the Orbit Magnets circle the Core Magnet). Nothing added later in the build appears under an
// earlier part; views of several parts together belong to the part where they come together.
export const PART_EXTRA: Record<string, PartExtra> = {
  "core-magnet": {
    scene: { id: "core-magnet-axes" },
    plots: [{ id: "core-magnet-axes" }, { id: "magnet-field-lag" }],
    topics: ["breathing-chamber", "magnetic-sources"],
    clock:
      "Nothing directly. It is the spring that makes the spheres breathe; the breathing makes the waves; the stored waves slow the room. Its own magnetic field energy slows nearby clocks by about 10⁻²¹ of a second per second.",
    status: "engineering",
    statusNote:
      "An ordinary spinning magnet. The open part is the spring it must be: one that loses less than a part in 3 × 10⁷ per cycle at 50 MHz.",
  },
  "orbit-magnets": {
    scene: { id: "orbit-magnets-paths" },
    plots: [{ id: "orbit-magnets-paths" }],
    topics: ["breathing-chamber", "magnetic-sources", "field-interference"],
    clock:
      "Nothing directly. They levitate the spheres and help spring them. Where their fields cross the Core Magnet's, the field energy adds or cancels (the interference layer), a part in 10²¹ of a clock's rate.",
    status: "engineering",
    statusNote:
      "Ordinary electromagnets on tilted orbits. Open: low enough loss at the proposed speed and load.",
  },
  "mass-spheres": {
    scene: { id: "base-chamber-in-step" },
    plots: [{ id: "base-chamber-staggered" }, { id: "base-chamber-in-step" }],
    topics: ["breathing-chamber", "temporal-charge"],
    clock:
      "A clock riding a sphere loses 62.6 s per hour (it moves at up to 0.26c). Their charged breathing is what launches the temporal waves.",
    status: "assumed",
    statusNote:
      "The spheres carry temporal charge, about q/m ≈ 3 here, some 1,700× what ordinary matter may carry. Without it they make only relativity's own ripple, ±4 × 10⁻²² at their clocks.",
  },
  "base-chamber": {
    scene: chamber(0, 0, 3),
    plots: [
      { id: "toolkit-base-chamber-scene" },
      { id: "l15-chamber-scene" },
      { id: "toolkit-magnetic-field-vectors" },
      { id: "chamber-magnets-lag" },
      { id: "chamber-load" },
      { id: "chamber-lapse" },
    ],
    topics: ["breathing-chamber", "temporal-charge", "magnetic-sources", "field-interference"],
    clock:
      "The source of every temporal wave in the machine. One chamber's wave is tiny (±2.5 × 10⁻¹² at 10 m); the rest of the build exists to add many of them up and keep them.",
    status: "assumed",
    statusNote:
      "Built exactly as the research archive builds it (s = 5, 4.61 m, 5,050 t). The breathing coupling to an outgoing wave is the temporal-charge assumption.",
  },
  "hyper-cube": {
    scene: { id: "toolkit-hyper-cube-scene" },
    plots: [
      { id: "hyper-time-cube-geometry" },
      { id: "hyper-time-cube-chambers" },
      { id: "toolkit-hyper-cube-scene" },
      { id: "l15-hyper-scene" },
      { id: "l15-hyper-lag-map" },
    ],
    topics: ["hyper-time-cube"],
    clock:
      "Twelve chambers breathing as one make a round wave 4.47× one chamber's. Its empty middle is calm.",
    status: "assumed",
    statusNote: "The geometry is exact. It inherits the base chamber's temporal charge.",
  },
  emitter: {
    scene: { id: "l15-emitter-pulse" },
    plots: [
      { id: "hyper-time-cube-emitter" },
      { id: "one-emitter-pulse-cut" },
      { id: "one-emitter-source-trace" },
      { id: "l15-emitter-pulse" },
      { id: "emitter-pulse" },
    ],
    topics: ["hyper-time-cube"],
    clock:
      "One emitter's burst rocks a clock it passes and leaves almost no lasting drag (Rule 2): waves move lag around in time; only their energy, stored, slows clocks.",
    status: "assumed",
    statusNote:
      "The emitter's strength is assumed. It was never derived from the new base chamber (ground-truth.md §2.4).",
  },
  "temporal-laser": {
    scene: { id: "l15-laser-beam" },
    plots: [
      { id: "laser-dish-assembly" },
      { id: "laser-timing-fronts" },
      { id: "l15-laser-beam" },
      { id: "l15-laser-cross-section" },
      { id: "laser-pulse" },
      { id: "laser-beam" },
    ],
    topics: ["temporal-laser"],
    clock:
      "At the focus a held clock loses about 0.08 s per hour on average under the square-root coupling. The laser delivers energy; it is the stored energy, not the beam, that the room's clock will feel.",
    status: "assumed",
    statusNote: "The phased-array timing is exact optics. The emitters' strength is assumed.",
  },
  "temporal-beam": {
    scene: { id: "beam-pulse-slice" },
    plots: [{ id: "beam-pulse-slice" }, { id: "l12-beam-pulse" }, { id: "l12-pulse-trace" }],
    topics: ["temporal-laser"],
    clock:
      "A passing pulse swings clocks up and down; averaged over the swing, almost nothing remains (Rule 2).",
    status: "assumed",
    statusNote: "Exact wave propagation; the source strength is assumed.",
  },
  "temporal-crystal": {
    scene: { id: "l13-crystal-map" },
    plots: [
      { id: "hyper-time-cube-site" },
      { id: "one-beam-crystal-wave" },
      { id: "one-beam-crystal-tune" },
      { id: "l13-crystal-map" },
      { id: "l13-crystal-spectrum" },
      { id: "l13-crystal-optimize" },
    ],
    topics: ["temporal-crystal"],
    clock:
      "It stores waves: at resonance the hollow core holds about 217× the bare beam's energy, and stored energy is what digs the temporal well (Rule 3).",
    status: "assumed",
    statusNote:
      "Exact multiple-scattering wave math. Each site must scatter with strength 5; real mass alone gives 4.7 × 10⁻²⁰.",
  },
  "crystal-a": {
    scene: { id: "crystal-a-layers" },
    plots: [{ id: "crystal-a-layers" }, { id: "crystal-resonance" }, { id: "crystal-gain" }],
    topics: ["temporal-crystal", "eight-lasers"],
    clock:
      "The crystal retuned for eight lasers; every later structure starts from it. A sharp optimum: 2.818 m spacing.",
    status: "assumed",
    statusNote: "Exact wave math; scatterer strength assumed.",
  },
  "mirror-laser": {
    scene: { id: "eight-lasers-layout" },
    plots: [{ id: "eight-lasers-layout" }],
    topics: ["eight-lasers"],
    clock:
      "Eight inward beams fill the crystal from every side, so the stored energy sits evenly around the middle.",
    status: "assumed",
    statusNote: "Exact geometry; emitter strength assumed.",
  },
  mantle: {
    scene: { id: "mantle-energy-shell" },
    plots: [
      { id: "sculpt-mantle-sites" },
      { id: "mantle-energy-a" },
      { id: "mantle-energy-shell" },
      { id: "mantle-energy-out" },
      { id: "mantle-per-watt" },
    ],
    topics: ["mantle-and-store"],
    clock:
      "Echoes timed to land in step: ×18 core energy for the same drive, so about 40× the clock drag per watt.",
    status: "assumed",
    statusNote: "Exact symmetric solve; scatterer strength assumed.",
  },
  reflector: {
    scene: { id: "kit-reflector" },
    plots: [{ id: "one-chamber-wave" }, { id: "reflector-sheet-wave" }, { id: "kit-reflector" }],
    topics: ["temporal-reflector"],
    clock:
      "A mirror for temporal waves. It is how the walls keep the waves in, and out of the passenger's room.",
    status: "assumed",
    statusNote: "Exact sheet-resonance math; the chambers' response is assumed.",
  },
  reflectors: {
    scene: { id: "reflector-slice-sites" },
    plots: [
      { id: "sculpt-reflector-sites" },
      { id: "reflector-slice-sites" },
      { id: "reflector-return-fraction" },
      { id: "reflector-per-watt" },
      { id: "exchange-rates" },
    ],
    topics: ["mantle-and-store"],
    clock:
      "99.96% of the waves come home, so the lasers only top up the store: 12,500× the clock drag per watt of the bare crystal.",
    status: "assumed",
    statusNote: "Exact symmetric solve; needs every cube placed within about 1 mm.",
  },
  "stasis-core": {
    scene: calm(0),
    plots: [{ id: "stasis-core-flat-clock" }, { id: "calm-room-rule" }],
    topics: ["stasis-core", "passenger"],
    clock:
      "This is where the clock is read. Energy held evenly all around a hollow room slows every clock in it equally, with no force and no tide (Birkhoff's theorem): the room runs at the inner wall's rate.",
    status: "exact",
    statusNote: "Exact general relativity. The room is empty space; it needs no new physics.",
  },
  "room-wall": {
    scene: { id: "room-wall-shielding-budget" },
    plots: [{ id: "room-wall-shielding-budget" }],
    topics: ["room-wall"],
    clock:
      "It keeps the waves off the passenger (their swing would shake a body apart; it must be under 10⁻¹⁶ at the chair). Its own 522 Earths of weight also slow the room.",
    status: "assumed",
    statusNote:
      "Its chambers carry temporal charge; its mass is the Strong-Wave Law's price, included in the exact solve.",
    alone: "wall",
  },
  "load-crystal": {
    scene: { id: "load-bearing-crystal-to-scale" },
    plots: [{ id: "load-bearing-crystal-to-scale" }, { id: "graded-crystal-cell-size" }],
    topics: ["load-bearing-crystal", "temporal-balance"],
    clock:
      "It holds the waves and carries load at 90% of relativity's stress limit. That stiffness makes the chamber 19× smaller and 15× lighter than waves alone would.",
    status: "assumed",
    statusNote:
      "The stress check is exact GR (dominant energy condition); the chambers are temporal-charge chambers.",
    alone: "crystal",
  },
  "stored-waves": {
    scene: { id: "calm-wave-energy" },
    plots: [
      { id: "calm-wave-energy" },
      { id: "stored-waves-clock-profile" },
      { id: "radiation-ball-balance" },
      { id: "three-sevenths-compactness" },
    ],
    topics: ["stored-waves"],
    clock:
      "What slows the room. Energy digs the temporal well (Rule 3): with the waves off the room runs at 0.55 s/s; with them in, 0.0086 s/s.",
    status: "assumed",
    statusNote:
      "The slowdown is exact GR and would be the same for any radiation, light included. Holding temporal waves is what needs the walls' temporal charge.",
    alone: "waves",
  },
  "outer-wall": {
    scene: { id: "outer-wall-units" },
    plots: [{ id: "outer-wall-units" }, { id: "local-wave-frequency" }],
    topics: ["outer-wall"],
    clock: "It keeps the waves in. Its 9,500 Earths add a little depth of their own.",
    status: "assumed",
    statusNote: "Temporal Reflector of temporal-charge chambers; mass from the Strong-Wave Law.",
    alone: "outer",
  },
  "outer-lasers": {
    scene: { id: "fill-chamber-cutaway" },
    plots: [
      { id: "fill-chamber-cutaway" },
      { id: "fill-the-chamber-clock" },
      { id: "calm-room-fill" },
      { id: "calm-trace" },
    ],
    topics: ["fill"],
    clock:
      "They fill the store: about 7.5 s at 4 × 10⁴⁵ W in the ideal budget. As the store fills, the room's clock falls from 0.55 to 0.0086 s/s.",
    status: "assumed",
    statusNote: "Emitter strength assumed; loading and leakage need their own time-dependent calculation.",
  },
  "time-stasis-chamber": {
    scene: { id: "chamber-cutaway-clock-rate" },
    plots: [
      { id: "chamber-cutaway-clock-rate" },
      { id: "calm-room-rate" },
      { id: "calm-all-profile" },
      { id: "calm-room-hour" },
    ],
    topics: ["time-stasis-chamber", "clock-result", "size-and-bill"],
    clock:
      "The passenger's clock runs at 0.0086 s/s: one hour outside is 31 seconds inside; a day inside is 116 days outside.",
    status: "assumed",
    statusNote:
      "The clock rate is an exact static GR solve with every part's mass in it. Open: stability of the assembled design, and loading it.",
  },
};
