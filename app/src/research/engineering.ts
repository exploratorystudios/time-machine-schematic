// The lab read as a temporal engineer reads it. Every plot answers one question: what does this do to
// a clock, and how close does it bring the room to its goal? So each plot carries a card that says
// which clock quantity it shows (steady slowing D, or the temporal-wave swing δD), whether its numbers
// follow from plain relativity or rest on temporal charge, its key number, what you are looking at and
// what to notice. Numbers are the ones his functions print on the plot or calmChamberData exports;
// machine.test.ts checks the room target against his data.

/** Which clock quantity a plot shows. */
export type Quantity = "D" | "dD" | "layout";
/** Where its numbers come from. */
export type Basis = "derived" | "charge" | "mixed" | "layout";

export const QUANTITY: Record<Quantity, { label: string; meaning: string; tone: string }> = {
  D: {
    label: "Slowing D",
    meaning: "A steady clock rate: how fast a clock runs, in seconds per far-away second (1 is normal).",
    tone: "bg-sky-500/15 text-sky-300 ring-sky-400/40",
  },
  dD: {
    label: "Waves δD",
    meaning:
      "Temporal waves: swings in clock rate that travel. They are made, carried and stored, and kept off the passenger.",
    tone: "bg-amber-500/15 text-amber-300 ring-amber-400/40",
  },
  layout: {
    label: "Layout",
    meaning: "Where the parts sit and how they move. No clock number of its own.",
    tone: "bg-ink/8 text-ink-muted ring-line",
  },
};

export const BASIS: Record<Basis, { label: string; meaning: string; tone: string }> = {
  derived: {
    label: "Derived",
    meaning:
      "Follows from plain relativity (with the project's assumed holding machinery). Nothing new is assumed.",
    tone: "bg-emerald-500/15 text-emerald-300 ring-emerald-400/40",
  },
  charge: {
    label: "Rests on temporal charge",
    meaning:
      "Needs temporal charge, the one stated hypothesis: matter that sends out, steers and reflects the round, breathing kind of temporal wave.",
    tone: "bg-fuchsia-500/15 text-fuchsia-300 ring-fuchsia-400/40",
  },
  mixed: {
    label: "Derived clocks, charged waves",
    meaning:
      "The clock readings follow from plain relativity; the temporal waves drawn leaving the parts rest on temporal charge.",
    tone: "bg-teal-500/15 text-teal-300 ring-teal-400/40",
  },
  layout: {
    label: "Geometry",
    meaning: "Positions and motions from his model. Nothing to derive or assume.",
    tone: "bg-ink/8 text-ink-muted ring-line",
  },
};

/** The goal every clock in the lab is measured against: calmChamberData.inventory.room_clock. */
export const ROOM_TARGET = 0.00858988597782811;
/** The swing the room wall must cut the stored waves to at the passenger (his block target). */
export const SWING_LIMIT = 1e-16;

export interface Card {
  q: Quantity;
  basis: Basis;
  /** The number the plot exists to show, with what it means for a clock. */
  key?: string;
  /** What you are looking at. */
  look: string;
  /** What to notice, in clock terms. */
  notice: string;
}

/** The four build steps as the clock chain: what each stage contributes to the room clock. */
export const STEP_ROLE: Record<number, string> = {
  1: "Make the waves. One base chamber barely slows time by itself (its Core Magnet's clock lags 7.5 attoseconds an hour); its breathing spheres are the source of the temporal waves.",
  2: "Carry and aim them. Twelve chambers make an emitter; 48 emitters on a dish make a Temporal Laser that meets at one focus 48.1 m away.",
  3: "Store them. Crystals, a Mantle and reflectors keep the waves in; the reflectors give 12,500× the clock drag per watt of a bare crystal.",
  4: "Turn stored energy into slowing, and shield the passenger: the room runs at 0.0086 s/s (31 s per outside hour) while the wall cuts the wave swing from 9.4 × 10⁻⁶ to about 10⁻¹⁶.",
};

export interface Figure {
  title: string;
  /** In order; the first is the one the library lists. */
  views: { id: string; label: string }[];
}

/**
 * Plots that are panels of one figure (one of his GIFs or toolkit views split across several plots).
 * The library lists the figure once; the workspace switches between its views.
 */
export const FIGURES: Figure[] = [
  {
    title: "Pair the Mass Spheres: staggered or in step",
    views: [
      { id: "base-chamber-staggered", label: "Staggered" },
      { id: "base-chamber-in-step", label: "In step" },
    ],
  },
  {
    title: "The Hyper Time Cube breathing as one",
    views: [
      { id: "toolkit-hyper-cube-scene", label: "Toolkit scene" },
      { id: "l15-hyper-scene", label: "Sliding in step" },
      { id: "l15-hyper-lag-map", label: "Field of the moving masses" },
    ],
  },
  {
    title: "One Temporal Emitter fires",
    views: [
      { id: "one-emitter-pulse-cut", label: "The pulse spreading" },
      { id: "one-emitter-source-trace", label: "What the source does" },
    ],
  },
  {
    title: "The Temporal Laser's steady beam",
    views: [
      { id: "l15-laser-beam", label: "Along the axis" },
      { id: "l15-laser-cross-section", label: "Across the focus" },
      { id: "laser-beam", label: "Two cuts as lines" },
    ],
  },
  {
    title: "Fire a Temporal Beam",
    views: [
      { id: "beam-pulse-slice", label: "Slice" },
      { id: "l12-beam-pulse", label: "In 3D" },
    ],
  },
  {
    title: "Wrap the crystal in a Temporal Mantle",
    views: [
      { id: "mantle-energy-a", label: "Crystal A alone" },
      { id: "mantle-energy-shell", label: "+ Mantle" },
      { id: "mantle-energy-out", label: "Mantle moved out 37.5 cm" },
      { id: "mantle-per-watt", label: "Clock drag per watt" },
    ],
  },
  {
    title: "Make a mirror out of chambers",
    views: [
      { id: "one-chamber-wave", label: "One chamber" },
      { id: "reflector-sheet-wave", label: "A sheet" },
      { id: "kit-reflector", label: "13 × 13 sheet (toolkit)" },
    ],
  },
  {
    title: "Make a larger store around the sources",
    views: [
      { id: "reflector-slice-sites", label: "The layout" },
      { id: "reflector-return-fraction", label: "What the lasers must top up" },
      { id: "reflector-per-watt", label: "Clock drag per watt" },
    ],
  },
  {
    title: "Feed the chamber with eight Temporal Lasers",
    views: [
      { id: "fill-chamber-cutaway", label: "Cutaway" },
      { id: "fill-the-chamber-clock", label: "Passenger's clock" },
    ],
  },
  {
    title: "The room clock while the chamber fills",
    views: [
      { id: "calm-room-fill", label: "Rate and time aged" },
      { id: "calm-trace", label: "Toolkit trace" },
    ],
  },
  {
    title: "Clock rate at every radius",
    views: [
      { id: "calm-room-rate", label: "All parts compared" },
      { id: "calm-all-profile", label: "Part by part, with probes" },
    ],
  },
];

const figureByPlot = new Map(FIGURES.flatMap((f) => f.views.map((v) => [v.id, f] as const)));
export const figureOf = (id: string) => figureByPlot.get(id);
/** The id the library lists for this plot: its figure's first view, or itself. */
export const leadOf = (id: string) => figureByPlot.get(id)?.views[0]?.id ?? id;
/** Plots the library does not list on their own (a later view of a figure). */
export const isFollower = (id: string) => leadOf(id) !== id;

/** Plots whose y axis is a clock rate in s/s that reaches the room: they carry the goal line. */
export const ROOM_LINE = new Set([
  "calm-room-rate",
  "calm-all-profile",
  "stored-waves-clock-profile",
  "calm-room-rule",
  "fill-the-chamber-clock",
  "calm-trace",
]);

const R = "rests on temporal charge";

export const CARDS: Record<string, Card> = {
  // ── 1 · The base Time Chamber ───────────────────────────────────────────────
  "core-magnet-axes": {
    q: "layout",
    basis: "layout",
    look: "The Core Magnet at the chamber's centre: its spin axis (pink) tilted 45° from the chamber axis (blue), and the cone the spin axis sweeps.",
    notice:
      "The magnet is the chamber's spring: the coils in later plots are its pull on each sphere. Its own field energy slows clocks only by attoseconds an hour, so its job is driving the breathing, not slowing time.",
  },
  "toolkit-magnetic-field-vectors": {
    q: "layout",
    basis: "derived",
    key: "Field 2.9 × 10⁻⁶ to 0.86 T around one chamber",
    look: "The field lines of the chamber's four magnets, coloured by field strength, with white arrows for each magnet's moment.",
    notice:
      "The field is strongest at the magnets and falls off fast. Above Level 3 the mirrored cubes' moments cancel and no lines are drawn: the magnetism stays local.",
  },
  "magnet-field-lag": {
    q: "D",
    basis: "derived",
    look: "How much a magnet's own field energy slows a nearby clock, against distance, along the axis and in the equator.",
    notice:
      "Field energy weighs something, so it slows clocks: plain relativity. The lag drops steeply with distance, which is why magnets alone can never slow a room.",
  },
  "chamber-magnets-lag": {
    q: "D",
    basis: "derived",
    look: "The same field-energy lag for the chamber's own four magnets, against distance from the centre.",
    notice: "Tiny and short-ranged. The magnets matter for what they drive, not for the slowing they cause.",
  },
  "orbit-magnets-paths": {
    q: "layout",
    basis: "layout",
    look: "The three Orbit Magnets, each on its own orbit loop in the XY, YZ and ZX planes, around the Core Magnet.",
    notice:
      "The three orbit planes keep the magnets' pull balanced in every direction, so the spheres breathe straight in and out.",
  },
  "base-chamber-staggered": {
    q: "dD",
    basis: "charge",
    key: "Six spheres breathing ±0.25 m about 1.75 m at 50 MHz",
    look: "The chamber's six Mass Spheres in three opposite pairs. Staggered: each pair a third of a cycle behind the next. In step: all six together.",
    notice: `Staggered, the round part of the wave cancels; in step, it adds. The design breathes in step, because only the round, breathing wave can be stored around a room. Its travel ${R}.`,
  },
  "base-chamber-in-step": {
    q: "dD",
    basis: "charge",
    key: "Six spheres breathing ±0.25 m about 1.75 m at 50 MHz",
    look: "All three sphere pairs breathing in step.",
    notice: `In step the round wave adds, which is what the design uses. Its travel ${R}.`,
  },
  "toolkit-base-chamber-scene": {
    q: "D",
    basis: "mixed",
    key: "A clock riding a sphere loses 62.6 s per hour; the Core Magnet's clock 7.5 attoseconds",
    look: "The whole base chamber, 4.61 m across and 5,050 t: Core Magnet, three Orbit Magnets, six charged Mass Spheres breathing in step at 50 MHz, the coils, and the wave rings it sends out. Style and Layer draw any of its fields.",
    notice:
      "Peak sphere speed is 0.26c, so a clock riding a sphere runs slow by special relativity (62.6 s/h). Held clocks barely move: the chamber is a wave source, not a slowing device. The rings leaving it rest on temporal charge.",
  },
  "l15-chamber-scene": {
    q: "layout",
    basis: "charge",
    look: "The same chamber as his Level 15 scene draws it: motion trails, the coil springs and the breath rings, one per breath.",
    notice: `Each breath sends out one ring. At 10 m that wave swings clocks by about ±2.5 × 10⁻¹² (his card), which ${R}.`,
  },
  "chamber-load": {
    q: "D",
    basis: "derived",
    look: "How much heavier the chamber gets as its parts move faster: the energy of motion, for all parts, spheres and magnets.",
    notice:
      "Moving mass is extra energy, and energy weighs. At the spheres' 0.26c peak the chamber is measurably heavier: that is plain relativity, not a new effect.",
  },
  "chamber-lapse": {
    q: "D",
    basis: "derived",
    look: "The steady clock lag across one chamber, from its centre outward.",
    notice:
      "One chamber's weight hardly slows time (its Core Magnet's clock lags 7.5 attoseconds an hour). The slowing the room needs comes from stored wave energy in step 4.",
  },

  // ── 2 · Making temporal waves ───────────────────────────────────────────────
  "hyper-time-cube-geometry": {
    q: "layout",
    basis: "layout",
    key: "12 chambers 7.00 m from the centre, 7.36 m apart, 18.6 m across",
    look: "Twelve base chambers on the corners of an icosahedron, joined by its 30 edges.",
    notice:
      "The icosahedron is the most symmetric arrangement of twelve points, so twelve chambers breathing together add up to one round wave.",
  },
  "hyper-time-cube-chambers": {
    q: "layout",
    basis: "layout",
    look: "The full-size Hyper Time Cube at rest: each chamber's six spheres and its Core Magnet.",
    notice: "This is one site of the crystal in step 3: the same cube, scaled down, is placed 250 times.",
  },
  "toolkit-hyper-cube-scene": {
    q: "D",
    basis: "mixed",
    key: "Empty centre: 22 attoseconds per hour; a clock riding a sphere: 62.6 s per hour (its speed)",
    look: "The live Hyper Time Cube: 72 spheres breathing in step and all twelve chambers sliding ±0.25 m together, so the cube breathes as one. Style and Layer draw its fields.",
    notice:
      "The cube's own weight barely slows its empty centre. Its job is the breathing: this is the Temporal Emitter's machinery. The waves leaving it rest on temporal charge.",
  },
  "l15-hyper-scene": {
    q: "dD",
    basis: "derived",
    look: "The twelve chambers sliding in and out in step, with his inside and outside clocks reading the change from the drive.",
    notice:
      "Even without temporal charge the moving masses swing nearby clocks, by gravity alone. That swing is tiny (next view), which is why the design needs charged spheres.",
  },
  "l15-hyper-lag-map": {
    q: "dD",
    basis: "derived",
    key: "Swing from the moving masses, in units of 1.9 × 10⁻²³",
    look: "The plane through the cube: how much the drive changes each clock's rate, from gravity alone.",
    notice:
      "Plain relativity gives about 10⁻²³ here. Temporal charge is what lifts the breathing wave to useful size, and that gap is the one hypothesis the design rests on.",
  },
  "hyper-time-cube-emitter": {
    q: "layout",
    basis: "layout",
    look: "One Temporal Emitter: all twelve chambers slide out and in along their radial lines while the spheres inside each breathe.",
    notice:
      "Two radial motions in step make one round pulse: the emitter is the Hyper Time Cube driven as a whole.",
  },
  "one-emitter-pulse-cut": {
    q: "dD",
    basis: "charge",
    key: "Four cycles at 50 MHz, then silence",
    look: "A cut through one emitter's pulse spreading out, blue and gold for the two signs of the swing.",
    notice: `A short, round burst leaves the emitter at light speed and thins as 1/distance. Its travel ${R}.`,
  },
  "one-emitter-source-trace": {
    q: "dD",
    basis: "charge",
    look: "The wave 0.5 m from the emitter against time since firing.",
    notice:
      "Four clean cycles, then nothing: the emitter fires pulses, which the laser times to meet at one focus.",
  },
  "l15-emitter-pulse": {
    q: "dD",
    basis: "charge",
    key: "First arrival at the focus: 80 ns",
    look: "One emitter's four-cycle burst in 3D, with five probe clocks reading the swing as it passes.",
    notice: `Each probe sees the pulse arrive at light speed for its distance. The swing it reads ${R}.`,
  },
  "emitter-pulse": {
    q: "dD",
    basis: "charge",
    look: "One emitter's wave at a single probe over time, with its envelope.",
    notice: "The envelope is what a clock feels: a brief swing in its rate while the pulse passes.",
  },
  "laser-dish-assembly": {
    q: "layout",
    basis: "layout",
    key: "48 emitters, each 48.1 m from the focus: 160 ns travel",
    look: "The Temporal Laser: 48 emitters on a hemispherical dish around one focus.",
    notice: "Equal path lengths mean every emitter's pulse arrives at the focus at the same moment.",
  },
  "laser-timing-fronts": {
    q: "layout",
    basis: "layout",
    look: "Each emitter's wave front travelling its 48.1 m path to the focus.",
    notice:
      "The dish does the timing: fire all 48 together and the fronts meet at the focus at once, with no delays to set.",
  },
  "l15-laser-beam": {
    q: "dD",
    basis: "charge",
    key: "Beam 2.6 m wide at the focus; 11% of the focus intensity leaks behind the dish",
    look: "The laser's steady beam on the plane through its axis, in dB against the focus.",
    notice: `The waves pile up in a 2.6 m spot at the focus. That focusing ${R}.`,
  },
  "l15-laser-cross-section": {
    q: "dD",
    basis: "charge",
    look: "The steady beam across the focus, in dB against its peak.",
    notice: "A round spot: the dish focuses equally in every direction across the beam.",
  },
  "laser-beam": {
    q: "dD",
    basis: "charge",
    look: "The steady beam's strength along the axis and across the focus, as two lines.",
    notice: "The peak sits at the focus, 24 m out, and falls off fast to either side.",
  },
  "laser-pulse": {
    q: "dD",
    basis: "charge",
    look: "A pulse's envelope at the focus over time, for the dish, a flat disk and rings of emitters.",
    notice:
      "Compare how sharply each aperture's pulse peaks at the focus: that peak is the swing a clock there feels.",
  },
  "beam-pulse-slice": {
    q: "dD",
    basis: "charge",
    key: "A 50 MHz pulse, four cycles per emitter, 48.1 m to the focus",
    look: "A slice through the dish's centre as one pulse leaves the emitters and converges.",
    notice: `The pulse brightens as it closes on the focus and spreads again past it. Its travel ${R}.`,
  },
  "l12-beam-pulse": {
    q: "dD",
    basis: "charge",
    look: "The same pulse in 3D: dots where the wave is strong, emitters lit while they fire, five probe clocks.",
    notice: "The cloud narrows to the focus about 80 ns after firing.",
  },
  "l12-pulse-trace": {
    q: "dD",
    basis: "charge",
    key: "The focus feels 2.4× the off-axis clock's peak",
    look: "One pulse as five probe clocks feel it: each clock's swing in rate against time since firing.",
    notice: `The focus clock swings hardest: aiming works. The swings ${R}.`,
  },

  // ── 3 · Holding the waves ───────────────────────────────────────────────────
  "hyper-time-cube-site": {
    q: "layout",
    basis: "layout",
    key: "250 sites, one Hyper Time Cube per site, 2.818 m apart",
    look: "Crystal A's 250 lattice sites, with one Hyper Time Cube drawn in its site.",
    notice:
      "The crystal is made of the same cubes as the emitter, used as scatterers: each one breathes with a passing wave and sends some back.",
  },
  "one-beam-crystal-wave": {
    q: "dD",
    basis: "charge",
    look: "A slice through a crystal driven by one beam: the steady wave, blue and amber for its two signs, with the hollow core marked.",
    notice: `The scattered waves add up in the hollow core: the crystal traps the wave where the room will be. The scattering ${R}.`,
  },
  "one-beam-crystal-tune": {
    q: "dD",
    basis: "charge",
    key: "135.6× the bare beam at the core at 50.10 MHz, against 4.1× at 49.00 MHz",
    look: "How strong the wave is at the crystal's core against the beam frequency, 49 to 51 MHz.",
    notice:
      "A sharp resonance: tune within a fraction of a percent and the core holds over a hundred times the beam alone.",
  },
  "l13-crystal-map": {
    q: "D",
    basis: "charge",
    key: "Core intensity 217× the beam alone: the core clock loses 71.8 s per hour (0.980 s/s)",
    look: "The crystal's wave map on the beam's axial plane, in dB against the bare beam, with five probe clocks.",
    notice: `This is where waves first become slowing: trapped wave energy at the core runs its clock 2% slow in his toolkit's beam model. That coupling ${R}.`,
  },
  "l13-crystal-spectrum": {
    q: "dD",
    basis: "charge",
    look: "Core build-up and transmission past the crystal against beam frequency (49 exact solves).",
    notice:
      "Read the peak's width: his quality factor Q, printed in the label, says how narrow the resonance is and how closely the lasers must hold their frequency.",
  },
  "l13-crystal-optimize": {
    q: "dD",
    basis: "charge",
    look: "Every crystal layout his search tries, by spacing and hollow-core size, coloured by core build-up.",
    notice:
      "His search tries spacings from 0.82 to 1.25 times the Bragg spacing (half a wavelength) and keeps the layout that builds the core highest.",
  },
  "crystal-a-layers": {
    q: "layout",
    basis: "layout",
    key: "250 sites in 7 layers, 2.818 m apart, inside an 11 m sphere",
    look: "Crystal A built layer by layer, with its centre site left empty.",
    notice: "The empty centre is the hollow core where the stored waves pile up.",
  },
  "crystal-resonance": {
    q: "dD",
    basis: "charge",
    look: "Crystal A's core wave energy against carrier frequency, ±1% around 50 MHz.",
    notice: "Read how narrow the peak is: that is how closely the lasers must hold their carrier.",
  },
  "crystal-gain": {
    q: "dD",
    basis: "charge",
    look: "Wave energy inside Crystal A against distance from the core, as a multiple of one bare beam.",
    notice:
      "Read the gain at 0, the hollow core where the room's waves pile up, against the lattice around it.",
  },
  "eight-lasers-layout": {
    q: "layout",
    basis: "layout",
    key: "8 aiming directions, one focus inside the crystal",
    look: "Eight Temporal Lasers on the diagonals of a cube, all aimed at Crystal A's core.",
    notice: "Eight beams from cube corners feed the core evenly from every side.",
  },
  "sculpt-mantle-sites": {
    q: "layout",
    basis: "layout",
    key: "462 added cubes, 11.2 to 18.7 m from the centre",
    look: "Crystal A with the Temporal Mantle's cubes added, nearest first.",
    notice: "The Mantle sits where the crystal's escaping waves can be thrown back in step with the core.",
  },
  "mantle-energy-a": {
    q: "dD",
    basis: "charge",
    key: "Core wave energy ×18 with the Mantle; ≈40× the clock drag per watt",
    look: "Wave energy on a slice through the core: Crystal A alone, with the Mantle, and with the Mantle moved out 37.5 cm.",
    notice: `The Mantle returns escaping waves in step: ×18 at the core. Move it 37.5 cm and they return out of step: ×0.42. Placement is everything. The echoes ${R}.`,
  },
  "mantle-energy-shell": {
    q: "dD",
    basis: "charge",
    look: "Wave energy with the Mantle in place.",
    notice: "The core lights up: ×18 Crystal A's wave energy.",
  },
  "mantle-energy-out": {
    q: "dD",
    basis: "charge",
    look: "Wave energy with the Mantle moved out 37.5 cm.",
    notice: "The echoes now arrive out of step and the core falls to ×0.42.",
  },
  "mantle-per-watt": {
    q: "D",
    basis: "charge",
    key: "About 40× the clock drag per watt of Crystal A alone",
    look: "Clock drag per watt of laser power for the three cases.",
    notice:
      "Clock drag per watt is the exchange rate from laser power to slowing. The Mantle raises it about 40×.",
  },
  "one-chamber-wave": {
    q: "dD",
    basis: "charge",
    look: "A plane wave meeting one chamber, which breathes with it and throws a little back in every direction.",
    notice: `One chamber is a weak mirror. Its echo ${R}.`,
  },
  "reflector-sheet-wave": {
    q: "dD",
    basis: "charge",
    look: "The same wave meeting a sheet of chambers half a wavelength apart.",
    notice:
      "In front the wave stands (incoming plus thrown back); behind, almost nothing passes. A sheet of chambers is a mirror.",
  },
  "kit-reflector": {
    q: "dD",
    basis: "charge",
    key: "Behind the sheet: 2 to 5% of the incoming wave's amplitude",
    look: "His toolkit's 13 × 13 sheet of chambers, 3 m apart, in a 50 MHz wave.",
    notice: "The same mirror at full size: the walls of step 4 are built this way.",
  },
  "sculpt-reflector-sites": {
    q: "layout",
    basis: "layout",
    key: "4,488 added cubes, out to 40 m",
    look: "Crystal A with the reflector cubes added, nearest first.",
    notice: "A much larger store: the reflectors throw back what the Mantle misses.",
  },
  "reflector-slice-sites": {
    q: "layout",
    basis: "layout",
    look: "A slice through the 40 m store: crystal sites, the close-in layer, reflector cubes, emitters and four beam lines.",
    notice: "The lasers feed the core along the beam lines; everything else is there to send waves back.",
  },
  "reflector-return-fraction": {
    q: "dD",
    basis: "charge",
    look: "Net wave power leaving the store, for the lasers alone and with the reflectors.",
    notice:
      "What leaves is what the lasers must keep topping up; the label gives how much the reflectors cut it.",
  },
  "reflector-per-watt": {
    q: "D",
    basis: "charge",
    key: "About 12,500× the clock drag per watt of Crystal A",
    look: "Clock drag per watt for Crystal A and the reflector layout.",
    notice: "The store holds waves so well that each watt of laser power buys 12,500 times the slowing.",
  },
  "exchange-rates": {
    q: "D",
    basis: "charge",
    key: "×1 bare crystal → ×38 Mantle → ×12,500 reflectors",
    look: "Rate 1, clock drag per watt, for the three wave stores at the same input power.",
    notice:
      "Rate 1 turns power into stored waves; rate 2, their weight, turns stored waves into slowing and is fixed by relativity. Better storage is the only lever.",
  },

  // ── 4 · The Time Stasis Chamber ─────────────────────────────────────────────
  "stasis-core-flat-clock": {
    q: "D",
    basis: "derived",
    key: "0.0086 s/s everywhere in the 5 m room",
    look: "The clock rate across the passenger's room with the chamber full.",
    notice:
      "One rate from the centre to the wall: no force and no tide on the passenger. The slowing is the weight of the stored energy around the room, which is plain relativity.",
  },
  "calm-room-rule": {
    q: "D",
    basis: "derived",
    key: "The room falls from 0.55 to 0.0086 s/s as the energy around it fills",
    look: "Clock rate against radius as the energy around the room goes from 0 to 100%.",
    notice: "The curve stays flat inside 5 m the whole time: a slow room is still a calm room.",
  },
  "room-wall-shielding-budget": {
    q: "dD",
    basis: "charge",
    key: "Swing 9.4 × 10⁻⁶ at the wall face, cut to about 10⁻¹⁶ over 25 e-folds",
    look: "The wave swing across the room wall, room on the left, on a log scale.",
    notice:
      "A 2.3 m wall of about 50 layers (320,000 chambers on its face) stops the stored waves before they reach the passenger. Reflecting them rests on temporal charge.",
  },
  "local-wave-frequency": {
    q: "dD",
    basis: "derived",
    key: "50 MHz at the outer wall → 3.28 GHz at the room wall",
    look: "The waves' local frequency against radius between the two walls.",
    notice:
      "Slower clocks see the waves blueshifted (local frequency = far frequency ÷ clock rate, plain relativity), so each wall must be tuned to the frequency it meets.",
  },
  "graded-crystal-cell-size": {
    q: "dD",
    basis: "derived",
    key: "Cells shrink from 3 m at the outer wall to 4.6 cm at the room face",
    look: "Local frequency from the outer wall to the room face, with the crystal cell size half a local wavelength.",
    notice: "The crystal is graded: each layer's spacing follows the blueshift so it stays in resonance.",
  },
  "load-bearing-crystal-to-scale": {
    q: "D",
    basis: "derived",
    key: "Waves alone: 31 km, 2.5 Suns. With a load-bearing crystal: 1.6 km, 0.17 Suns",
    look: "Two chambers to scale that hold the same 5 m room at 0.0086 s/s.",
    notice:
      "Letting the crystal carry 20% of the load makes the chamber 19× smaller and 15× lighter, held at 90% of relativity's stress limit.",
  },
  "radiation-ball-balance": {
    q: "D",
    basis: "derived",
    key: "At focus ×10^7.1 the centre clock runs 60× slower than the edge clock",
    look: "Clock rate inside a ball of trapped radiation as the focus (centre ÷ edge energy) rises.",
    notice:
      "Trapped radiation weighs, so the centre slows: plain relativity. Each layer slows the next (Temporal Balance), which a single shell cannot do.",
  },
  "three-sevenths-compactness": {
    q: "D",
    basis: "derived",
    key: "Compactness settles at 3/7 = 0.43, well short of 1 (a black hole)",
    look: "How compact the radiation ball gets as its focus rises, with the 3/7 limit and the black-hole line.",
    notice:
      "However hard you focus, trapped radiation alone never collapses: it settles at 3/7. The chamber stays clear of a horizon.",
  },
  "calm-wave-energy": {
    q: "D",
    basis: "derived",
    key: "56,000 Earths of stored wave energy (3 × 10⁴⁶ J)",
    look: "The stored waves' energy density against radius, between the room wall and the outer wall.",
    notice:
      "This energy is what slows the room: 70% of the chamber's mass (56,000 of 80,000 Earths) is stored waves.",
  },
  "stored-waves-clock-profile": {
    q: "D",
    basis: "derived",
    key: "Room clock 0.55 s/s with the waves off, 0.0086 s/s with them stored",
    look: "Clock rate against radius as the stored waves rise, with the waves-off curve for comparison.",
    notice:
      "With the waves off, the walls and crystal still gravitate (0.55 s/s). The stored waves take the room the rest of the way.",
  },
  "outer-wall-units": {
    q: "layout",
    basis: "layout",
    key: "1.5 million chambers, 3 m apart, at 1.04 km",
    look: "Seven neighbouring outer-wall units to scale.",
    notice: "Half a 50 MHz wavelength apart: the outer wall is a reflector sheet that closes the store.",
  },
  "fill-chamber-cutaway": {
    q: "D",
    basis: "derived",
    key: "4 × 10⁴⁵ W for 7.5 s fills the chamber",
    look: "A log-radius cutaway coloured by clock rate while the eight lasers fill the store.",
    notice: "The slow region spreads inward to the room as the store fills.",
  },
  "fill-the-chamber-clock": {
    q: "D",
    basis: "derived",
    key: "Passenger's clock: 0.55 → 0.0086 s/s in 7.5 s",
    look: "The passenger's clock rate against far-away time while the lasers fill the store.",
    notice:
      "Filling is fast: in 7.5 outside seconds the passenger's hour shrinks from 33 minutes to 31 seconds.",
  },
  "calm-room-fill": {
    q: "D",
    basis: "derived",
    look: "The room clock's rate and the time the passenger has aged, against far-away time over a fill.",
    notice:
      "The aged-time line flattens as the rate falls: the passenger almost stops ageing once the store is full.",
  },
  "calm-trace": {
    q: "D",
    basis: "derived",
    look: "His toolkit's trace of the passenger's clock (and any probe you pick) over one fill period.",
    notice: "Single parts are flat lines; only the whole chamber and the lasers change as the store fills.",
  },
  "chamber-cutaway-clock-rate": {
    q: "D",
    basis: "derived",
    key: "0.24 Suns, 1.04 km across: room at 0.0086 s/s",
    look: "The assembled chamber as a log-radius cutaway coloured by clock rate, each part appearing in turn.",
    notice:
      "Room, room wall, graded crystal, stored waves, outer wall: the slowing deepens toward the centre and is flat inside the room.",
  },
  "calm-room-rate": {
    q: "D",
    basis: "derived",
    key: "Whole chamber: 0.0086 s/s in the room",
    look: "Clock rate against radius for the whole chamber and for each part alone.",
    notice:
      "No part alone gets close; the stored waves do most of it, and together the parts multiply. Every curve is an exact static solve of relativity.",
  },
  "calm-all-profile": {
    q: "D",
    basis: "derived",
    look: "Held clocks at every radius for the part you choose, with his six probe clocks.",
    notice: "Pick a part to see what it does to the clocks alone; the whole chamber fills over time.",
  },
  "calm-room-hour": {
    q: "D",
    basis: "derived",
    key: "One outside hour = 30.9 s in the room (33 min with the waves off)",
    look: "Three clocks over one distant hour: outside, the room with the waves off, and the full chamber.",
    notice: "This is the machine's result: half a minute of ageing per outside hour.",
  },

  // ── Foundations ─────────────────────────────────────────────────────────────
  "speed-deficit": {
    q: "D",
    basis: "derived",
    key: "At half light speed a clock loses 13.4%",
    look: "The fraction of time a moving clock loses against a resting one, against its speed.",
    notice:
      "Special relativity: slow at everyday speeds, steep near light speed. A clock riding a chamber's sphere (0.26c peak) loses about 62 s an hour.",
  },
  "moving-temporal-wells": {
    q: "D",
    basis: "derived",
    key: "1,357 ns per hour at the barycentre; 509 ns at the outer clock",
    look: "The clock-rate field of two orbiting planet lattices as a surface that dips where clocks run slow.",
    notice:
      "Mass makes a well in the clock rate, and the wells move with the masses: the steady part of the temporal field.",
  },
  "binary-potential-wells": {
    q: "D",
    basis: "derived",
    look: "The gravitational potential of the binary as clock lag, turning with the orbit.",
    notice:
      "A timing experiment sees two things: the moving wells (here) and passing waves. Both are plain relativity.",
  },

  // ── Earlier designs (superseded) ────────────────────────────────────────────
  "time-chamber-ten-parts": {
    q: "layout",
    basis: "layout",
    look: "The original ten-part chamber: a central magnet, three outer electromagnets and six heavy masses on turning orbits.",
    notice: "Superseded by the breathing base chamber of step 1.",
  },
  "time-cube-corners": {
    q: "layout",
    basis: "layout",
    look: "An early Time Cube: a chamber at each of a cube's eight corners.",
    notice: "Superseded by the Hyper Time Cube of step 2.",
  },
  "six-cube-network": {
    q: "layout",
    basis: "layout",
    look: "Six Time Cubes around a centre, one along each direction.",
    notice: "An early network; the design moved to crystals of Hyper Time Cubes.",
  },
  "layered-lattice-cutaway": {
    q: "layout",
    basis: "layout",
    look: "A planet-sized lattice of chambers in two bands around a cavity.",
    notice: "The Time Planet: an early attempt to slow clocks with sheer mass.",
  },
  "toolkit-level-scene": {
    q: "D",
    basis: "derived",
    look: "His toolkit's levels 1 to 11, from one chamber up to formations around a black hole, with probe clocks.",
    notice:
      "Each level slows clocks by its mass and motion alone, with no stored waves: the approach the stasis chamber replaced.",
  },
  "time-ring-clock-spots": {
    q: "D",
    basis: "derived",
    key: "14.4, 24.0 and 68.3 µs per hour at three spots",
    look: "Seven planet lattices around a central mass, with three clock spots.",
    notice: "Microseconds an hour: planet-scale mass slows clocks, but nowhere near the stasis chamber.",
  },
  "lattice-release-scene": {
    q: "D",
    basis: "derived",
    key: "Released, it collapses from 1 AU to 0.04 AU in 3.7 years",
    look: "Twelve Time Rings let go from rest, falling together under their own gravity.",
    notice:
      "Magnets supply only 6 × 10⁻¹⁷ of the force needed to hold the shape: why the project assumes holding machinery.",
  },
  "level-7-formation": {
    q: "layout",
    basis: "layout",
    look: "Twelve rings orbiting a central mass of about 0.79 Suns, a bit wider than Mars's orbit.",
    notice: "The scale the early designs needed for their slowing.",
  },
  "l8-scene-3d": {
    q: "layout",
    basis: "layout",
    look: "Twelve formations on inclined orbits around a spinning black hole.",
    notice: "The largest early design.",
  },
  "i3d-natural-orbit-scene": {
    q: "D",
    basis: "derived",
    key: "16 µs per hour just outside",
    look: "Twelve assemblies on their natural orbits around a central primary.",
    notice: "Letting the lattice orbit instead of holding it: the slowing stays in microseconds an hour.",
  },
  "orb-gravity-scene": {
    q: "layout",
    basis: "layout",
    look: "Saved N-body runs of 6, 7 or 12 bodies under their mutual gravity.",
    notice: "Checks which layouts stay apart without contact.",
  },
  "wave-lab-network": {
    q: "D",
    basis: "derived",
    key: "Centre clock: 13 attoseconds per hour",
    look: "His nested chamber lab: one chamber, a cube of eight, or the 48-chamber network in motion.",
    notice: "Networks of chambers barely slow time by their weight: the waves, not the mass, are the lever.",
  },
};

export const cardFor = (id: string): Card | undefined => CARDS[id];
