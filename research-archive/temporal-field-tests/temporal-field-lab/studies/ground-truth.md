# Ground truth: temporal mechanics and the time machine, bottom to top (2026-12-11)

Re-derived from the sources, not from memory:
- the research record (`rotating_chambers_temporal_fields_report.html` §6–8);
- `temporal-mechanics-report.md` (Laws 1–9);
- the explainer's Rules 1–5 and part names;
- `studies/time-chamber-coupling.md`.

Every number marked ✔ was recomputed independently in `scratchpad/audit/basics.py` (no lab code).

## 0. What is measured
- **Clock rate** q = dτ/dt: seconds a clock ticks per second of a far-away reference clock. **Lag** D = 1 − q.
- **Two dials only (Rule 1, Law 1):**
  - depth in a well: D ≈ U, with U = GM/(rc²);
  - speed: D_v = 1 − √(1−β²).
  - A stasis passenger sits still, so only depth counts.
- **Energy digs the well (Rule 3, Law 5).** Any energy counts, light and waves included: D(x) = (2G/c⁴)∫u/|x−x′| for radiation-like energy, whose active source is ρc²+3p = 2u.
- **Swings cancel (Rule 2, Law 3).** A temporal wave δD redistributes lag in time. Only about A²/4 survives. Waves deliver energy; the energy does the slowing.
- **Held temporal fields don't pull; moving ones do (Rule 5).** A static scalar field has ρ + p_r + 2p_t = 0.
- **No negative energy anywhere (Law 9).** Positive mass theorem; ω > 40,000 keeps the breathing mode's energy positive.
- **Hard limits from relativity:**
  - a single held thin shell gives q ≥ 0.200 s/s ✔ (dominant energy condition);
  - radiation balls are capped by the Three-Sevenths Ceiling;
  - the weak-field formulas used in the lab hold only for U ≲ 0.05.

## 1. The parts, smallest first

| # | Part | What it is | Status |
|---|---|---|---|
| 1 | **Old base Time Chamber** (research record §6–7) | Central magnet, 3 orbiting electromagnets, 6 Mass Spheres in 3 pairs. Pairs at 1.75 ± 0.25 m breathe a third of a cycle apart ("traveling"). The whole chamber turns on two axes. 5,050 kg ×1000 = 5.05e6 kg ✔, envelope 2.306 m ✔ | Exact (model.js matches the Python) |
| 2 | **New base Time Chamber** (temporal-charge) | The same parts and motions, but the spheres carry temporal charge and all 3 pairs breathe **in sync**. The Core Magnet resists any change in total volume. The Orbit Magnets levitate and spring the spheres. Breathing at 1.75 m is kR = 1.834, 98% of the strongest amplitude (96% in power) ✔. Coupling g ≈ 0.34, so springs need loss Q ≥ 3e7 ✔ (levitation ~1e8). ±0.25 m at 50 MHz peaks at 0.262c ✔. A rider on a sphere loses 62.6 s/h ✔ | Designed in the study. **Assumes temporal charge** (see §3) |
| 3 | **Hyper Time Cube** | 12 base chambers on an icosahedron | Geometry only |
| 4 | **Temporal Emitter** | A Hyper Time Cube breathing as a whole | **Strength assumed** ("whatever strength I like"), never derived from part 2 |
| 5 | **Temporal Laser / Mirror Laser** | 24 + 24 emitters on 3 m and 6 m rings; the outer ring fires 1.84 ns early. Mirror Laser = laid out on the beam line's 3 mirror planes | Exact phased-array math; emitter strength assumed |
| 6 | **Temporal Crystal** | Hollow lattice of scatterers storing waves (Foldy–Lax, e^{−ikr}, 1/α = 1/α₀ + ik/4π) | Exact wave math. Scatterer strength assumed 5; the real strength from mass is 4.7e-20 ✔ |
| 7 | **Temporal Reflectors** (and Mantle) | Inverse-designed outer sets that send leaking waves home | Exact symmetric solve; the same strength assumption |
| 8 | **Time Stasis Chamber** | Stasis Core + crystal + reflectors + 8 Mirror Lasers | Assumed-strong: 0.952 s/s at 4e45 W. Temporal-charge sculpted: 1.2e46 W, flat space |
| 9 | **Hyper-Focusing Lattice** | Steers trapped wave energy into a ball around the core. Exact self-gravity (p = ρ/3), Three-Sevenths Ceiling | Exact GR for any radiation; steering assumed |

Consistency checks that pass ✔:
- 4e45 W × 5 ms = 2e43 J = 37 Earths;
- 2GE/(c⁴·7 m) = 0.047, matching the 0.048 wave lag;
- c⁵/G = 3.6e52 W.

## 2. Errors and mismatches found

1. **Level 15 part 7 said "in its own gravity".** The search only reached gravity **1/1000** of its real strength (γ = 1.02e-3).
   - At full strength the chambers' own weight puts the core at U ≈ 0.3–0.37 (0.29 ✔ rough). That is far past the weak-field formulas both search engines use.
   - **No design has been shown to work at full gravity.** The flat design keeps ×1.7e-5 of its effect there (study).
2. **The new chamber in part 1 isn't the chamber the structures use.** Structure chambers are sized to their gaps:
   - breathing radius 60% of the gap;
   - stroke 40% of the gap, at most 0.5 m;
   - mass from the Strong-Wave Law, 0.04–11 Earths each.

   Part 1 shows research size and research weight.
3. **The Hyper Time Cube scene (part 2)** draws new chambers, but its drive and clock sweep are the old research array's pre-computed 0.32 Hz data.
4. **Emitters and lasers were never rebuilt from the new chamber.** Their strength is still the assumed one.
5. **Explainer Rule 2 says the swing collapses "past about ±0.55".** That is the retired gravitational-wave-rate stand-in (A ≈ 0.56 ✔). With the stiff breathing law (ω = 40,000), a free wave collapses at **A ≈ 0.002** ✔. The report's Law 4 says ~0.001; same order, different criterion. The rule's conclusion gets stronger.
6. **The GPU search engine is slower than the JavaScript one it replaced:**
   - ~2 min/step on the PC and ~15 min/step on Kaggle;
   - against ~0.5–1 min/step for the 8-core JS runs, because of 20 position-shift rounds per step and a bigger candidate pool;
   - the Kaggle T4 is slow at float64.

## 3. The one assumption everything wave-based rests on
- In pure GR there are **no free temporal waves** (Law 4). They need the scalar breathing mode.
- Ordinary matter couples to that mode at most 4(q/m)² ≤ 1.25e-5 (Cassini), i.e. **q/m ≤ 1.8e-3** ✔. At that coupling (or at gravity-only strength, s = 4.7e-20) crystals, reflectors and emitters do nothing.
- The temporal-charge chamber needs **q/m ≈ 3 (inner) to ≈ 2,000 (reflectors)**: about 1,700× to 1,000,000× the bound for ordinary matter. It is a new kind of matter.
- It obeys no-negative-energy (mass ≥ 2GQ²/(R_min c²)). It is still a boost to temporal mechanics beyond known physics, as large as the old "strength 5" one, just honestly priced in mass.
- **What needs no new physics:**
  - Rule 3 (energy digs the well) works for any radiation, including light, which has real mirrors.
  - The exact GR results (held-shell floor, Three-Sevenths Ceiling, the radiation-ball self-gravity of the Hyper-Focusing Lattice) are the same whichever radiation carries the energy.
  - And weight: at equal mass, the chambers' weight slows the core ~5× more than their waves do.

## 4. Fixes applied in the lab (Level 15)
- Part 7 relabelled: the search's gravity is 1/1000 of full strength, and at full strength no design exists yet.
- Part 1 note: research size and weight. The structures' chambers are sized to their gaps and weigh 0.04–11 Earths.
- Part 2 note: drive and clock numbers are the old research array's.
- Parts 3–4 notes: emitter strength is assumed, not derived from the new chamber.

## 5. Approach A, step 1: exact strong-gravity solver (`gr_static.py`, `radiation_ball.py`)
**Solver validated against textbook results (all pass):**
- uniform-density star centre rate at 2M/R = 0.2, 0.5, 0.8 (exact to 6 digits);
- single held shell limit 2M/R = 24/25 and floor 0.200;
- 16 doubling shells 0.0095114.

**Trapped radiation, exact self-gravity.** Light works as well as any other radiation (p = ρ/3). Massless wall for now. Uniform 1 m zone (density within 1% of the peak).

| focus (core ÷ wall energy) | wall radius | 2M/R | radiation energy | core clock rate |
|---|---|---|---|---|
| 10² | 50 m | 0.460 | 0.0079 Suns | 0.232 |
| 10⁴ | 541 m | 0.429 | 0.079 | 0.0756 |
| 10⁶ | 5.3 km | 0.428 | 0.77 | 0.0239 |
| **10^7.78** | **41 km** | **0.429** | **6.0** | **0.00858** |
| 10¹⁰ | 533 km | 0.429 | 77 | 0.00239 |

**What this shows:**
- **Exact relation:** core rate = (wall clock rate) × focus^(−1/4) (Tolman's law for radiation in balance). This is exact GR, and it holds whatever carries the energy. **Temporal waves cannot beat light here**: the same law caps any trapped-radiation chamber.
- **The earlier Level 14 hyper-focus value is confirmed:** 0.008578 s/s at focus 10^7.78. Its size and energy (20.7 km, 3 Suns) used a looser zone definition. With a strict 1%-uniform 1 m zone it is 41 km and 6 Suns.
- **Still to do for A:**
  1. Add the wall's own mass (dominant energy condition). The earlier estimate was ≈0.5 Suns, moving 0.00858 → ≈0.0080.
  2. **Stability.** Past the maximum-mass point (focus ≈ 10–100), a radiation ball is dynamically unstable. Approach A stands or falls on whether a causal feedback (wall and steering responding within light-travel time) can hold it. That needs the radial perturbation modes and their growth times, solved exactly.

## 6. The passenger must survive (`survival_check.py`, `hollow_core.py`)
**The old designs focused the waves onto the chair. That is lethal:**
- the hyper-focus ball puts 7e40 J/m³ on the passenger, and holding a body 1 m from the centre takes 4.6e13 g;
- a temporal wave that swings the passenger's clock by A shakes the passenger by ~c²kA (equivalence principle). Survivable shaking needs **A ≲ 1e-16 at the passenger**.

The same holds for light or temporal waves: whatever carries that energy must not reach the person.

**Temporal-mechanics fix: the calm Stasis Core.** Exact GR (Birkhoff): energy held all around a hollow room slows the room's clock with **exactly zero force and zero tide inside**. So:
- the Hyper-Focusing Lattice focuses the wave energy down to the room's wall, not onto the chair;
- the room wall is a Temporal Reflector that keeps the waves out.

**Exact solve.** Room radius 1.5 m. Trapped waves (p = ρ/3) between a room wall and an outer wall. Both walls meet the dominant energy condition with minimal mass. Tolman check passes (0.099981 vs 0.1).

| room clock | focus | wave energy at room wall (s = ρRi²) | outer radius | total mass | room-wall mass |
|---|---|---|---|---|---|
| 0.0086 | 4.8e7 | 0.004 | 21.5 km | 3.54 Suns | 2.9 Earths |
| 0.0086 | 4.8e7 | 0.045 | 6.4 km | 1.06 Suns | 35 Earths |
| 0.0086 | 4.8e7 | 0.06 | 5.6 km | 0.92 Suns | 49 Earths |
| 0.001 | 2.6e11 | 0.045 | 475 km | 78 Suns | 35 Earths |

- The room wall's limit (dominant energy) is s = 0.091. Results with s ≥ 0.1 are invalid.
- Reference design (s = 0.045):
  - room clock 0.0086: 1 hour inside = 116 hours outside;
  - stored 1.9e47 J, which fills in 47 s at 4e45 W.

**What the room wall must do (the real hard parts):**
1. Hold 8e41 Pa of wave pressure.
2. Cut the wave swing from 2.4e-3 to 1e-16, about 31 e-folds of band-gap blocking.
3. **Be round to ~2e-16.** The wall's lopsided part pulls on the passenger with tidal scale G·m_wall/R³ = 4e15 s⁻².

**Holding:**
- Earlier analysis: an unsteered focus ball is stable only to core ≈ 0.26–0.33 s/s.
- 0.0086 depends on the lattice's steering holding it. That is the assumed holding mechanism; only relativity's limits are checked.

## 7. Finding the best calm-room Time Stasis Chamber (`stasis_envelope2.py`)
**Model, exact static GR.** Room radius L. The Temporal Crystal around it holds temporal-wave energy:
- **waves** carry a fraction f of the energy, stress ρ/3 in every direction;
- **the crystal** (Hyper Time Cubes plus their holding machinery) carries the rest and bears load. Its stress stays within ±its energy density (dominant energy); the margin version keeps 10% inside that;
- **room wall and outer wall** are minimal-mass and meet the dominant energy condition;
- **no horizon:** 2m/r ≤ 0.9 everywhere.

"Off" = waves released, crystal and walls stay. Results scale with L.

**Solver checks:**
- reproduces hollow_core.py exactly (Ro/L 4276, M/L 1040);
- self-similar analytic check: with f = 0.8 the clock falls as r^0.875 and Ro/L ≈ 131; numerical 118.

**Room clock 0.0086 (1 h inside = 116 h outside), crystal at the stress limit:**

| waves f | Ro/L | M/L (m of GM/c²) | max 2m/r | off clock |
|---|---|---|---|---|
| 1.0 (waves only) | 3,203 | 780 | 0.67 | 0.74 |
| 0.9 | 481 | 136 | 0.71 | 0.71 |
| 0.8 | 118 | 37.6 | 0.81 | 0.64 |
| 0.7 | 66.5 | 21.9 | 0.83 | 0.52 |
| 0.5 | 33.0 | 11.5 | 0.82 | 0.31 |

**With the 10% margin, room L = 1.5 m:**

| room clock | f | outer radius | mass | off clock |
|---|---|---|---|---|
| 0.0086 | 0.8 | 240 m | 16,700 Earths (0.05 Suns) | 0.63 |
| 0.0086 | 0.9 | 865 m | 54,000 Earths | 0.69 |
| 0.003 | 0.8 | 861 m | 60,000 Earths | 0.57 |
| 0.001 | 0.8 | 3.3 km | 229,000 Earths | 0.52 |

**Survival requirements:**
- **Tides from lopsidedness:** tide ≈ 0.6c²·ε·Σ(dm/r³).
  - A 1.5 m room needs the crystal, walls and wave pattern **round to ~1e-16**.
  - A 100 m room needs ~4e-13; a 1 km room ~4e-11.
  - With coherent 1 mm placement errors, the room must be ~28 km across (f = 0.8: 723 Suns).
  - Full mirror symmetry (48-fold) removes the designed quadrupole. Only errors and l ≥ 4 lumps remain.
- **Wave blocking at the room wall:** cut the swing from ~3e-3 (1.5 m room) or 1.7e-7 (28 km room) to 1e-16, i.e. 31 or 21 e-folds.
- **Switching** is safe for the passenger: spherically symmetric changes outside leave the room flat (Birkhoff).
- **Entering and leaving** with the waves off still means climbing the off-state well: (1/q_off − 1)·mc².

## 8. (SUPERSEDED by §9: its room wall, built from real chambers, would be a black hole) the calm-room Time Stasis Chamber (`final_chamber.py`, `final_chamber.json`, `room_wall.py`)
**Choices accepted by the user (2026-12-11):**
- 80% of the energy as temporal waves;
- crystal stresses 10% inside relativity's limit;
- perfect roundness assumed of the holding mechanism.

**Two consistency corrections to section 7's 1.5 m room:**
1. A 50 MHz temporal wave is 6 m long, and the trapped-wave model needs the waves to sit many wavelengths out. A new base chamber is ~4.6 m across, so the crystal can't be finer than ~5 m.
2. The room wall must block the waves. With the lab's strength-5 scatterers spaced 5 m apart, blocking is 0.19 e-folds per metre. Cutting the swing to 1e-16 takes **139 m** of reflector crystal.

**Bottom to top:**

| part | value |
|---|---|
| Stasis Core (the room) | radius 5 m, flat inside: zero force, zero tide |
| Room wall: blocking Temporal Reflector | 5 m → 144 m, ~99,000 chambers of ~0.016 Earths, total 1,615 Earths; cuts the swing 3.1e-5 → 1e-16 |
| Temporal Crystal + stored waves | 144 m → 23 km. Waves 1.24e6 Earths (6.7e47 J); load-bearing crystal ~3.1e5 Earths (~0.02 Earths per chamber at the inner edge) |
| Outer wall | ~48,000 Earths |
| Total | **4.8 Suns, outer radius 23 km**, max 2m/r = 0.79 (no horizon) |
| Room clock, waves on | **0.0086 s/s** (1 h inside = 116 h outside) |
| Room clock, waves off | 0.63 s/s (the crystal's and walls' own weight) |
| Fill time at 4e45 W | 167 s |
| Roundness needed (assumed) | ~1e-12 |

**Assumptions, stated plainly:**
- **Temporal waves and reflector strength 5:** temporal charge, approach B.
- **The holding mechanism:** crystal stresses at 90% of the limit, perfect roundness, and holding the trapped waves steady.
- **Chamber density:** about 1e21 kg/m³, consistent with the Strong-Wave-Law chamber masses.

The structure's gravity is exact GR. Every solver was checked against textbook results.

## 9. Correction: both walls built from real temporal-charge chambers (`room_wall_mass.cjs`, `final_chamber2.py`)
**What was wrong in §8.**
- §8 gave the room wall only relativity's minimum mass (1,615 Earths).
- But the wall must throw the waves back, and by the Strong-Wave Law (same method as focus-wall.cjs) its chambers must weigh much more:
  - at 50 MHz and 4.1e38 J/m³ that is ≥ 34,000 Earths at 144 m, so 2GM/Rc² = 2.1 for the wall alone: a black hole;
  - the outer wall at 23 km would add ~6e5 Earths.
- §8 also ignored that a wave keeps its far-away frequency, so its local frequency rises as 1/a(r) on the way in.

**Fix.**
- Each wall's mass = max(relativity's minimum, Strong-Wave chamber mass), included in the exact GR solve.
- Strong-Wave wall mass ∝ u·R²/f_local, so higher frequency means lighter walls.

**Room clock 0.0086, 5 m room, 80% waves:**

| frequency at the room wall | room-wall thickness | outer radius | total mass | room wall | outer wall |
|---|---|---|---|---|---|
| 50 MHz | 147 m | 55 km | 13.0 Suns | 34,300 E | 611,000 E |
| 500 MHz | 14.7 m | 5.1 km | 1.22 Suns | 3,430 E | 60,400 E |
| **3.28 GHz (outer wall at 50 MHz)** | **2.2 m** | **1.04 km** | **0.241 Suns (80,000 E)** | **522 E** | **9,500 E** |
| 5 GHz | 1.5 m | 0.98 km | 0.218 Suns | 343 E | 6,440 E |
| 50 GHz | 0.15 m | 0.83 km | 0.173 Suns | 58 E | 1,760 E |

**Recommended (3.28 GHz row):**
- The outer wall and the Mirror Lasers are real new base chambers at 50 MHz.
- The waves speed up ×66 on the way in.
- The room wall is made of chambers 66× smaller (breathing radius ~2.7 cm, tuned to 3.3 GHz).
- Waves 56,000 Earths (3.0e46 J, filled in 7.5 s at 4e45 W); crystal 14,000 Earths; max 2m/r 0.74.

**Accepted by the user: option A (2026-12-11).**
- In the lab as Level 15 parts 8–14 (calm-chamber.js, calm-chamber-data.js from calm_export.py).
- The export matches the solver: room 0.0085899 s/s full, 0.5517 s/s with the waves released.
- Parts alone (room clock): room wall 0.603, crystal 0.721, waves 0.072, outer wall 0.959.
- Deeper variant (deeper.py), room 0.001: 2.40 Suns, outer radius 11.4 km, room wall tuned to 30.8 GHz (outer wall still 50 MHz), max 2m/r 0.79.

## 10. The Temporal Mantle, measured (2026-12-11, `scratchpad/mantle/*.cjs` on the lab's own stasis-wave.js)
- **What it is:** the "matched shell" design: crystal A (250 cubes, 2.818 m, radius 11 m) plus 462 searched cubes at 11.2–18.7 m, 712 in all, standard lasers.
- **Effect at the same laser drive:**
  - core energy ×18.3;
  - power drawn ×0.447;
  - per watt ×39.4 (the record says 38).
- **It works by timing:** moving every Mantle cube radially outward
  - by 0.375 m (λ/16) gives ×0.25 per watt;
  - by 0.75 m gives ×0.08;
  - by 3 m gives ×0.44.

  The echoes must land in step with the crystal's ringing.
- **The 4,738-cube reflector design does not contain the Mantle** (zero shared cubes). It grew its own close-in layer instead: 24 cubes inside 11.5 m and 216 at 11.5–19 m, with 4,248 farther out. The lab label is fixed (viewer.js: 'Close-in layer' unless design = shell).
- **Crystal A's spacing is a sharp eight-laser optimum** (standard lasers, temporal drag per watt):

  | spacing | 2.6 m | 2.75 m | 2.818 m | 2.9 m | 3.16 m |
  |---|---|---|---|---|---|
  | drag per watt | 1.7e-52 | 9.2e-53 | **9.4e-52** | 1.2e-52 | 9.6e-53 |
- **Waves alone versus the load-bearing crystal, for a 5 m room at 0.0086** (`stasis_envelope2.run`, minimum walls):

  | design | outer radius | mass |
  |---|---|---|
  | waves only | 15.3 km | 2.52 Suns |
  | f = 0.8 with 10% margin | 0.80 km | 0.168 Suns |

  That is 19× smaller and 15× lighter.
