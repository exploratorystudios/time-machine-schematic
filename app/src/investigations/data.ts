// Questions we asked of the machine, each answered by a calculation in the research archive
// (research-archive/temporal-field-tests/temporal-field-lab/studies/*). Numbers are the scripts' printed
// results; the plots here are the closed-form relations those scripts use, drawn live, or their recorded
// points where no closed form exists. Claude computed these; they are not part of Austin's model, and the
// plots say so (provenance "agent-generated").
import type { PlotSpec, Series } from "@/plot/contract";

export type Verdict = "works" | "limit" | "ruled-out" | "open";

export const VERDICT: Record<Verdict, { label: string; tone: string }> = {
  works: { label: "Works, with accepted physics", tone: "good" },
  limit: { label: "A hard limit", tone: "warn" },
  "ruled-out": { label: "Ruled out", tone: "bad" },
  open: { label: "Open", tone: "neutral" },
};

export interface Investigation {
  id: string;
  title: string;
  question: string;
  verdict: Verdict;
  /** One or two sentences: the answer. */
  answer: string;
  numbers: [string, string][];
  /** How it was worked out, in steps. */
  how: string[];
  /** Key relation, KaTeX. */
  tex?: string;
  /** Scripts under research-archive/temporal-field-tests/temporal-field-lab/studies/. */
  scripts: string[];
  /** Machine parts it bears on. */
  parts: string[];
  /** Sources outside this project. */
  refs?: { label: string; url: string }[];
  plot?: () => PlotSpec;
}

const span = (a: number, b: number, n: number, log = false) =>
  Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    return log ? a * (b / a) ** t : a + (b - a) * t;
  });

const spec = (
  id: string,
  title: string,
  axes: PlotSpec["axes"],
  series: Series[],
  note?: string,
): PlotSpec => ({
  id: `inv-${id}`,
  title,
  dims: 2,
  axes,
  series,
  provenance: "agent-generated",
  note,
});

export const INVESTIGATIONS: Investigation[] = [
  {
    id: "nested-chambers",
    title: "Nesting chambers: a stasis chamber inside a bigger one",
    question: "Put the Option A chamber in the middle of a much larger copy. Do the slowdowns multiply?",
    verdict: "works",
    answer:
      "Yes, almost exactly. The big room's clock multiplies the small chamber's: at 10,000× scale the passenger runs at 7.4 × 10⁻⁵ s/s, so 1 hour inside is 1.54 years outside. The cost is size: the big chamber is 2,410 Suns and 10,400 km across.",
    numbers: [
      ["Small chamber alone", "0.0086 s/s · 0.241 Suns · 1.04 km"],
      ["Big chamber at 1,000×", "passenger 7.77 × 10⁻⁵ s/s (1 h : 1.47 yr) · 241 Suns"],
      ["Big chamber at 10,000×", "passenger 7.41 × 10⁻⁵ s/s (1 h : 1.54 yr) · 2,410 Suns"],
      ["Big chamber at 10⁶×", "passenger 7.38 × 10⁻⁵ s/s (1 h : 1.55 yr) · 2.4 × 10⁵ Suns"],
      ["At 250× (everything scaled)", "no static solution: the small chamber is too heavy for that room"],
      ["Same 50 MHz parts, 1,000×", "passenger 8.5 × 10⁻⁵ s/s (1 h : 1.34 yr) · 218 Suns"],
    ],
    how: [
      "Scale Option A up k× (room wall at 7.28k m, outer wall at 1,042.6k m), two ways: every part scaled (its waves at 3.28 GHz/k), or the same 50 MHz chambers with only the structure scaled.",
      "Solve the big chamber exactly (static GR, β = 0) with the small chamber's 0.241 Suns sitting inside its room wall.",
      "Inside the big room the small chamber is a point mass in a calm room, so the lapse there is C·√(1 − 2M_s/r), matched to the big room wall.",
      "The passenger's clock is the small chamber's own 0.00859 times the big room's lapse where it sits.",
    ],
    tex: "N_\\text{passenger} = N_\\text{small}\\cdot N_\\text{big room} \\approx 0.00859 \\times 0.00863 = 7.4\\times10^{-5}",
    scripts: ["nested-chamber.cjs", "nested-chamber-model.cjs"],
    parts: ["time-stasis-chamber", "stasis-core"],
    plot: () => {
      const k = [1000, 1e4, 1e6];
      return spec(
        "nested",
        "Passenger clock with a chamber nested in a k× bigger one (recorded solves)",
        {
          x: { label: "big chamber scale k", scale: "log" },
          y: { label: "passenger clock", unit: "s/s", scale: "log", range: [3e-5, 0.02] },
        },
        [
          {
            kind: "points",
            label: "Everything scaled k×",
            x: k,
            y: [7.7695e-5, 7.4146e-5, 7.3791e-5],
            size: 8,
          },
          {
            kind: "points",
            label: "Same 50 MHz parts",
            x: [250, ...k],
            y: [1.0349e-4, 8.5219e-5, 8.1385e-5, 8.0994e-5],
            size: 8,
          },
          { kind: "hline", label: "Option A alone, 0.0086 s/s", y: 0.00859 },
        ],
        "Points are the solves printed by nested-chamber.cjs; nothing is interpolated.",
      );
    },
  },
  {
    id: "time-hole",
    title: "The Time Hole: a charged shell with no stress",
    question:
      "Is there a shell whose clock can go as slow as you like, without breaking relativity's stress limit?",
    verdict: "works",
    answer:
      "Yes: a shell charged to the extremal limit (charge = mass, in natural units) floats with zero stress, because its electric push exactly cancels its weight. Its room clock is 1 − M/R and goes to zero smoothly. The catch is the field: at room size it is 10⁸× the field that tears electrons out of the vacuum, so it would discharge instantly. A shell that holds its charge for the age of the universe is 2 × 10⁷ Suns and 3 × 10¹⁰ m across.",
    numbers: [
      ["Charge per mass", "1 extra proton per 1.1 × 10¹⁸ hydrogen atoms"],
      [
        "Room-size shell (7.28 m), clock 0.0086",
        "4.9 × 10⁻³ Suns · field 1.1 × 10⁸× Schwinger · discharges in 10⁻⁴⁷ yr",
      ],
      ["Smallest shell that lasts 13.8 Gyr", "R 3.1 × 10¹⁰ m · 2.1 × 10⁷ Suns · field 0.025× Schwinger"],
      ["Same shell at clock 10⁻¹²", "same size and mass: 1 h inside = 1.1 × 10⁸ years outside"],
      ["Proper depth of its throat at clock 10⁻⁶", "14.8 R (flat space: 1 R)"],
      ["Thrust to hover where clock = 0.01", "black hole: 25/M · Time Hole: 0.98/M"],
    ],
    how: [
      "Outside an extremal charged mass (Reissner–Nordström with Q = M) the lapse is N = 1 − M/r, never negative.",
      "The Israel junction for a thin shell gives its surface energy and stress; with Q = M the stress is exactly zero at every radius, so the dominant energy condition holds all the way down.",
      "The field at the shell is Q/R²; compared with the Schwinger field, pair creation gives the discharge time.",
      "Solving for the smallest R that keeps the field low enough to last 13.8 billion years gives the big, long-lived version.",
    ],
    tex: "N_\\text{room} = 1 - \\frac{M}{R}\\quad(Q = M):\\qquad \\text{uncharged shell } N = \\sqrt{1-\\tfrac{2M}{R}} \\ge \\tfrac15",
    scripts: ["time-hole.cjs"],
    parts: ["stasis-core", "time-stasis-chamber"],
    plot: () => {
      const r = span(1, 12, 400);
      const s = span(25 / 12, 12, 300);
      return spec(
        "time-hole",
        "Room clock inside a shell of mass M and radius R",
        {
          x: { label: "shell radius R", unit: "M (G = c = 1)", range: [0, 12] },
          y: { label: "room clock", unit: "s/s", range: [0, 1.15] },
        },
        [
          {
            kind: "line",
            label: "Time Hole (extremal charge, zero stress): 1 − M/R",
            x: r,
            y: r.map((v) => 1 - 1 / v),
          },
          {
            kind: "line",
            label: "Uncharged shell: √(1 − 2M/R), stops at R = 25M/12 (stress limit)",
            x: s,
            y: s.map((v) => Math.sqrt(1 - 2 / v)),
            dashed: true,
          },
          { kind: "hline", label: "Uncharged floor: 0.2 s/s", y: 0.2, bad: true },
        ],
      );
    },
  },
  {
    id: "past-zero",
    title: "Past zero: what happens inside R = M",
    question: "Shrink the Time Hole below R = M and 1 − M/R goes negative. Does time run backward in there?",
    verdict: "limit",
    answer:
      "No. The negative sign is bookkeeping: the metric uses N², which is (1 − M/r)² and never negative, and time still points to the future on the far side. Measured against the outside, the clock rebounds from zero, but no signal from in there can ever reach out, and no room can be parked there: a static wall inside R = M needs more tension than energy.",
    numbers: [
      ["Clock at r = M (the horizon)", "0"],
      ["Clock at r = M/2", "back to 1, on paper"],
      ["Static wall inside R = M", "hoop tension 1/(4πR) > energy (2 − M/R)/(4πR): breaks the stress limit"],
      ["Direction of time inside", "future (checked in ingoing Eddington–Finkelstein coordinates)"],
    ],
    how: [
      "The physical quantity is the metric coefficient −N² dt². For the Time Hole N² = (1 − M/r)² ≥ 0, so time stays time on both sides (unlike a black hole, where 1 − 2M/r flips sign and time and space swap).",
      "The future direction inside was checked in coordinates that cross the horizon smoothly.",
      "The thin-shell junction redone for R < M gives a hoop tension larger than the shell's energy density for every R < M.",
      "Idealized, an infalling charged shell bounces and exits through a white hole into another universe's future; perturbations (the Aretakis instability of extremal horizons) probably seal that off.",
    ],
    tex: "-N^2\\,dt^2 = -\\Big(1-\\frac{M}{r}\\Big)^2 dt^2 \\le 0 \\quad\\text{for every } r",
    scripts: ["time-hole.cjs"],
    parts: ["stasis-core"],
    plot: () => {
      const r = span(0.2, 4, 500);
      return spec(
        "past-zero",
        "Clock rate around an extremal Time Hole, measured against the outside",
        {
          x: { label: "radius r", unit: "M", range: [0, 4] },
          y: { label: "clock rate |1 − M/r|", unit: "s/s", range: [0, 2] },
        },
        [
          {
            kind: "line",
            label: "|1 − M/r| (rebounds, never reverses)",
            x: r,
            y: r.map((v) => Math.abs(1 - 1 / v)),
          },
          {
            kind: "line",
            label: "1 − 2M/r of a black hole (goes negative: time and space swap)",
            x: r.filter((v) => v >= 0.5),
            y: r.filter((v) => v >= 0.5).map((v) => Math.max(0, 1 - 2 / v)),
            dashed: true,
          },
          { kind: "hline", label: "far-away clock, 1 s/s", y: 1 },
        ],
        "Inside r = M no signal reaches the outside, so this ratio can never be measured.",
      );
    },
  },
  {
    id: "speed-hole",
    title: "A speed-up hole: can a room's clock run fast?",
    question: "Can any static room run faster than a clock far away, so time inside passes quicker?",
    verdict: "ruled-out",
    answer:
      "Not with positive energy. If energy plus radial pressure is never negative (the null energy condition), the clock anywhere inside a static body is at most √(1 − 2m/r) ≤ 1: a proof, confirmed on 567 random bodies (the fastest centre clock found was 0.99994 s/s). Speeding up needs tension beyond the energy density, which is the negative energy we ruled out.",
    numbers: [
      ["Random bodies obeying ε + p ≥ 0", "567 tested · fastest centre clock 0.99994 s/s"],
      ["Pure vacuum energy (p = −ε)", "exactly 1.000000 s/s: the edge"],
      ["Tension 1.01× energy (NEC broken)", "1.004 s/s"],
      ["Tension 1.5× energy", "1.23 s/s"],
    ],
    how: [
      "Static, spherical: (ln N)′ = (m + 4πr³p_r)/(r(r − 2m)) with N(∞) = 1.",
      "If p_r ≥ −ε, the numerator is at least m − r m′, which integrates to ln N ≤ ½ ln(1 − 2m/r) ≤ 0.",
      "The script checks it numerically on random density and tension profiles (seeded; bodies with a horizon inside are rejected as not static), then shows what breaking the condition would buy.",
    ],
    tex: "\\varepsilon + p_r \\ge 0 \\;\\Rightarrow\\; N(r) \\le \\sqrt{1-\\frac{2m(r)}{r}} \\le 1",
    scripts: ["speed-hole.cjs"],
    parts: [],
    plot: () =>
      spec(
        "speed-hole",
        "Fastest centre clock against how far the null energy condition is broken (recorded runs)",
        {
          x: { label: "radial tension beyond the energy density", unit: "× ε" },
          y: { label: "centre clock", unit: "s/s", range: [0.95, 1.25] },
        },
        [
          {
            kind: "points",
            label: "Ball of ε = 0.05 with extra tension",
            x: [0, 0.01, 0.1, 0.5],
            y: [1, 1.00408, 1.04155, 1.22574],
            size: 8,
          },
          { kind: "hline", label: "Positive energy: never above 1 s/s", y: 1, bad: true },
        ],
      ),
  },
  {
    id: "spinning-shell",
    title: "Spinning the outer wall",
    question:
      "If we spin the chamber's outer wall, does the room pick up twist that changes the passenger's time?",
    verdict: "limit",
    answer:
      "Barely. Spinning Option A's outer wall at the light-speed cap drags the room at 0.01% of the shell's spin: the room's frame turns once per 0.29 s outside. A Time Hole shell drags far harder (99.35% at clock 0.0086), but its own spin is capped at N·c/R, so it freezes as the clock goes to zero. Twist splits time by direction; it never slows the average clock.",
    numbers: [
      ["Option A outer wall, spun", "room dragged 0.01% · frame turns once per 291 ms outside"],
      ["Extra shell at 1.05× (+0.087 Suns)", "room now 0.00491 s/s · dragged 0.06%"],
      ["Extra shell at 3× (+0.72 Suns)", "room now 0.00293 s/s · dragged 0.06%"],
      ["Time Hole shell at clock 0.0086", "room dragged 99.35%, but spin capped at N·c/R"],
    ],
    how: [
      "Slow-rotation (Hartle) frame dragging inside a thin shell, with the shell's rim speed capped at c.",
      "For heavier shells the hoop stress is checked against the dominant energy condition (S/σ ≤ 1).",
      "For the zero-stress Time Hole shell the drag fraction has a closed form, ω/Ω = 4q/(3 + 4q) with q = 1/N − 1.",
    ],
    tex: "\\frac{\\omega}{\\Omega} = \\frac{4q}{3+4q},\\qquad q = \\frac1N - 1",
    scripts: ["spinning-shell.cjs"],
    parts: ["outer-wall", "time-stasis-chamber"],
    plot: () => {
      const n = span(1e-6, 0.999, 400, true);
      return spec(
        "spinning-shell",
        "How much of a Time Hole shell's spin the room picks up",
        {
          x: { label: "room clock N", unit: "s/s", scale: "log", range: [1e-6, 1] },
          y: { label: "room's drag ω/Ω", unit: "%", range: [0, 115] },
        },
        [
          {
            kind: "line",
            label: "4q/(3 + 4q), q = 1/N − 1",
            x: n,
            y: n.map((N) => {
              const q = 1 / N - 1;
              return (100 * 4 * q) / (3 + 4 * q);
            }),
          },
          { kind: "points", label: "Option A's outer wall: 0.01%", x: [0.00859], y: [0.01], size: 8 },
        ],
      );
    },
  },
  {
    id: "wave-tilt",
    title: "Tilting light cones with the stored waves",
    question:
      "Could the chamber's stored temporal waves tip light cones over, the first step to a time loop?",
    verdict: "ruled-out",
    answer:
      "No. The strongest wobble in Option A is h = 5.3 × 10⁻³ at the room wall, which tilts light cones by ±0.53%. Tipping one needs h ≈ 1, 189× more; and a half-wavelength of waves that strong is already a horizon (it needs h = 1.10, which would take 43,000× Option A's wave energy).",
    numbers: [
      ["Largest wobble", "h = 5.3 × 10⁻³ at 7.3 m (3.27 GHz): cones tilt ±0.53%"],
      ["Smallest wobble", "h = 1.28 × 10⁻³ at 1,042.6 m (50 MHz): ±0.13%"],
      ["Needed to tip a cone", "h ~ 1: 189× too weak"],
      ["Hoop check", "a half-wavelength is a horizon at h = 1.10; Option A sits at 2M/R = 2.3 × 10⁻⁵"],
      ["Energy to reach h = 1.10", "4.3 × 10⁴× Option A's"],
    ],
    how: [
      "The local wave strain follows from the stored energy density and the local (blueshifted) frequency, Isaacson's ε = ω²h²/(32π) in G = c = 1, with the waves carrying 0.8 of the crystal's energy.",
      "A light cone tips over when the metric's wobble is of order one.",
      "The hoop conjecture applied to one half-wavelength of wave: mass inside vs radius gives 2M/R = π²h²/12.",
    ],
    tex: "\\frac{2M}{R}\\Big|_{\\lambda/2} = \\frac{\\pi^2 h^2}{12} = 1 \\;\\Rightarrow\\; h = 1.10",
    scripts: ["wave-tilt.cjs"],
    parts: ["stored-waves", "room-wall"],
    plot: () => {
      const h = span(1e-4, 2, 300, true);
      return spec(
        "wave-tilt",
        "Light-cone tilt and hoop compactness against wave strength",
        {
          x: { label: "wave strain h", scale: "log", range: [1e-4, 2] },
          y: { label: "fraction", scale: "log", range: [1e-8, 10] },
        },
        [
          { kind: "line", label: "cone tilt ≈ h (tips over at 1)", x: h, y: h },
          {
            kind: "line",
            label: "half-wavelength compactness π²h²/12 (horizon at 1)",
            x: h,
            y: h.map((v) => (Math.PI ** 2 * v * v) / 12),
            dashed: true,
          },
          {
            kind: "points",
            label: "Option A's strongest: h = 5.3 × 10⁻³",
            x: [5.3e-3],
            y: [5.3e-3],
            size: 9,
          },
          { kind: "hline", label: "tipping / horizon", y: 1, bad: true },
        ],
      );
    },
  },
  {
    id: "crossed-lasers",
    title: "Crossing a Temporal Laser with a light laser",
    question: "Fire a Temporal Laser through an ordinary laser beam. What does each do to the other's clock?",
    verdict: "works",
    answer:
      "The temporal beam rocks the light's clock: at the light laser's own vacuum limit, the temporal swing at the focus is ±2.4 × 10⁻⁹, five billion times the light's own clock dip (4.5 × 10⁻¹⁹). The light comes out phase-modulated, with sidebands at ±50 MHz. At Option A's fill power the swing reaches ±4.9 × 10⁻⁴ and smears the light over ±69 GHz.",
    numbers: [
      ["Light's vacuum limit through a 2.6 m spot", "1.23 × 10³⁴ W (Schwinger)"],
      ["Both at that power: temporal swing", "±2.42 × 10⁻⁹ (5.3 × 10⁹× the light's dip)"],
      ["Light phase modulation", "β ≈ 6.8 × 10⁻³ rad → sidebands at ±50 MHz, 2.3 × 10⁻³% of the light"],
      ["Option A fill power (5 × 10⁴⁴ W)", "swing ±4.87 × 10⁻⁴ · light smeared over ±69 GHz"],
      ["Kugelblitz threshold for the spot", "9.1 × 10⁵¹ W combined"],
    ],
    how: [
      "Light is capped by the Schwinger field (above it the vacuum makes pairs); its own clock dip at the focus is its energy's gravity.",
      "The temporal beam's clock swing at the focus scales as √P (wave amplitude).",
      "A swinging clock along the light's path shifts its frequency by δω/ω ~ h: a phase modulator of index β ≈ h·ν_light/(2ν_t).",
    ],
    tex: "h_\\text{focus} \\propto \\sqrt{P},\\qquad \\beta \\approx \\frac{h\\,\\nu_\\text{light}}{2\\,\\nu_t}",
    scripts: ["crossed-lasers.cjs"],
    parts: ["temporal-laser", "temporal-beam"],
    refs: [],
    plot: () => {
      const p = span(1e30, 1e46, 200, true);
      return spec(
        "crossed-lasers",
        "Clock swing at the focus against temporal-laser power",
        {
          x: { label: "temporal laser power", unit: "W", scale: "log" },
          y: { label: "clock swing at the focus", unit: "s/s", scale: "log", range: [1e-20, 1e-2] },
        },
        [
          {
            kind: "line",
            label: "Temporal beam: 2.42 × 10⁻⁹ · √(P / 1.23 × 10³⁴ W)",
            x: p,
            y: p.map((v) => 2.42e-9 * Math.sqrt(v / 1.23e34)),
          },
          { kind: "hline", label: "Light laser's own dip at its limit, 4.5 × 10⁻¹⁹", y: 4.53e-19 },
          {
            kind: "points",
            label: "Recorded: light limit and Option A fill power",
            x: [1.23e34, 5e44],
            y: [2.42e-9, 4.87e-4],
            size: 8,
          },
        ],
      );
    },
  },
  {
    id: "polarization",
    title: "Polarizing a Temporal Laser",
    question: "Can a Temporal Laser be polarized like light, and rotated?",
    verdict: "limit",
    answer:
      "Not as built. Every emitter is a Hyper Time Cube breathing as one, which makes the breathing (spin-0) kind of wave: one state, nothing to rotate, like sound. The squeezing (spin-2) kind has two polarizations 45° apart, but a uniformly breathing icosahedron cancels it exactly up to l = 5. A polarized laser would drive the cube's six opposite pairs in a quadrupole pattern instead.",
    numbers: [
      ["Our wave", "breathing mode, spin 0: a single state"],
      ["Squeeze kind", "spin 2: + and ×, 45° apart, same after 180°"],
      ["Icosahedron's corners", "Σ nᵢnⱼ = 4δᵢⱼ: quadrupole (and all l ≤ 5) exactly zero"],
      [
        "Leak",
        "the cube is ~1 wavelength across, so l ≥ 6 leaks out (not computed); the dish cancels most of it on axis",
      ],
    ],
    how: [
      "Classify the wave by what a uniform breathing source can emit.",
      "Sum the icosahedron's corner directions: their second moment is isotropic, so the quadrupole vanishes.",
      "On the beam axis the 48-emitter dish is nearly symmetric, which suppresses the twofold pattern a spin-2 wave needs.",
    ],
    tex: "\\sum_{i=1}^{12} n_i n_j = 4\\,\\delta_{ij}",
    scripts: [],
    parts: ["hyper-cube", "emitter", "temporal-laser"],
  },
  {
    id: "backward-travel",
    title: "Going backward in time",
    question: "Can anything we've built be turned around to reach the past?",
    verdict: "open",
    answer:
      "Not with what we have. Everything here engineers one thing, the clock rate N, and N > 0 means time only runs forward. Every known route to the past needs either twist (frame dragging) on a scale we can't build, or a wormhole throat held open by negative energy, which our rules forbid. One construction stays open: Ori's 2007 vacuum core in a dust shell meets every energy condition, but its stability is unproven.",
    numbers: [
      [
        "Spinning cylinders and cosmic strings (van Stockum, Tipler, Gott)",
        "need infinite length or more energy than an open universe holds",
      ],
      ["Wormhole + Time Hole", "the Time Hole is half of it; the throat needs negative energy"],
      ["Ori's dust model (2007)", "every energy condition met; stability unproven"],
      ["Quantum simulated loops", "post-selection: they don't carry anything back"],
      [
        "Rule of any loop",
        "self-consistency: you join a past that already had you in it, never before the machine was switched on",
      ],
    ],
    how: [
      "Hawking's chronology protection: a time machine built in a bounded region needs negative energy, unless the construction is as special as Ori's.",
      "Our parts change N only; loops need the shift (twist) term of the metric, which we have never engineered (see Spinning the outer wall and Tilting light cones).",
    ],
    scripts: [],
    parts: [],
    refs: [
      {
        label: "Ori 2007, closed timelike curves in a vacuum/dust spacetime",
        url: "https://arxiv.org/abs/gr-qc/0701024",
      },
      {
        label: "Carroll, Farhi, Guth 1992, an obstacle to building a time machine",
        url: "https://ntrs.nasa.gov/citations/19920038834",
      },
      {
        label: "Lloyd et al. 2011, closed timelike curves via post-selection",
        url: "https://arxiv.org/abs/1005.2219",
      },
    ],
  },
  {
    id: "gravity-walls",
    title: "Real gravitational waves instead of temporal charge",
    question: "Could the walls trap ordinary gravitational waves, removing the temporal-charge assumption?",
    verdict: "ruled-out",
    answer:
      "No. Mirror walls for real gravitational waves would have to be 10× heavier than the room wall and 43× heavier than the outer wall: 1.2 Suns inside 1 km, a black hole. The wall mass grows with the chamber's size, so no size escapes it. Gravity's grip on gravity is too weak, which is why the design assumes temporal charge.",
    numbers: [
      ["Room wall needed", "10× Option A's"],
      ["Outer wall needed", "43× Option A's"],
      ["Total", "1.2 Suns inside 1 km: a black hole"],
    ],
    how: [
      "A mirror sheet of resonant mass pairs at half-wavelength spacing must re-radiate the incident strain h of the stored waves; with only gravity's coupling (no temporal charge) that fixes each pair's mass.",
      "Count the pairs over each wall and compare with Option A's temporal-charge walls (522 and 9,500 Earths); then check 2M/R for the total.",
    ],
    scripts: ["gravity-crystal.cjs"],
    parts: ["room-wall", "outer-wall", "reflectors"],
  },
  {
    id: "temporal-charge",
    title: "Deriving temporal charge from known physics",
    question:
      "Can temporal charge come from an accepted theory (scalar–tensor gravity) instead of being assumed?",
    verdict: "ruled-out",
    answer:
      "Not within DEF-type scalar–tensor theories. Spontaneous scalarization can give compact matter a coupling of order one, enough for the inner parts, but the couplings strong enough are excluded by binary pulsars unless the scalar has a mass, and with the mass GW170817 allows, the scalar's tide in the room would kill the passenger. Temporal charge stays an assumption.",
    numbers: [
      ["Needed", "q/m ≈ 3 (inner parts) to ≈ 2,000 (reflectors); Cassini allows 1.8 × 10⁻³"],
      ["Scalarization at β = −6", "q/m 0.2–0.33 (matches Damour & Esposito-Farèse 1993)"],
      ["Massless β < −4.3", "excluded by binary pulsars"],
      ["Massive scalar, β ≲ −8.5", "GW170817: range ≲ 20 m → tide on the passenger ~8 × 10¹³ g"],
      ["Second-vacuum bubble", "works at rest (0.04 g) but its edge is lethal to cross (~10¹⁷ g)"],
    ],
    how: [
      "Damour–Esposito-Farèse coupling A = exp(βφ²/2): α = βφ is near zero in the solar system and order one inside a scalarized body.",
      "Solve stars, then the chamber itself, with both wall scalar jumps from the walls' actual stress, counting unstable modes.",
      "Check every candidate against the full theory's bounds, mass included, and against the passenger's tide.",
    ],
    tex: "A(\\varphi) = e^{\\beta\\varphi^2/2},\\qquad \\alpha = \\beta\\varphi,\\qquad q/m = \\alpha/2",
    scripts: ["scalarization.cjs", "st-chamber.cjs", "st-weak.cjs", "bubble.cjs"],
    parts: ["mass-spheres", "base-chamber", "room-wall", "outer-wall"],
    refs: [
      {
        label: "Kuan et al. 2023, scalar mass bounds from GW170817",
        url: "https://arxiv.org/abs/2309.01709",
      },
    ],
  },
];

export const investigationById = new Map(INVESTIGATIONS.map((i) => [i.id, i]));
