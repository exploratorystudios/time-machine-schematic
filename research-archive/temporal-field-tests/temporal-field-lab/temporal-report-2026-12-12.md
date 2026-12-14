# Temporal report: temporal waves, temporal charge and the scalar–tensor chamber

*12 December 2026, final version. Covers the work from "can math prove temporal waves?" onward, including the follow-up that worked through every item the first version left open. The conversation itself is in `tests/conversation-2026-12-12.txt`. Each result names the script that produced it; all scripts are in `studies/` and in the project zip.*

Every claim carries one of four labels:
- **Exact:** follows from general relativity or the stated theory with no further assumptions.
- **Computed:** a numerical result from the project's models, checked as described.
- **Hypothesis:** an assumption about nature that experiment could confirm or rule out.
- **Open:** not yet settled.

---

## 1. Summary

1. **Temporal waves exist in plain general relativity.** *Exact.*
   - Clock-rate swings travel freely at light speed in empty space, as the "squeeze" kind: faster one way, slower at right angles.
   - The "breathing" kind, where every clock around a point slows together, can only exist where energy and pressure are present.
   - Pulsar timing arrays report strong evidence of exactly these clock swings (NANOGrav, 2023).
   - Earlier project text that said relativity has no temporal waves was wrong. See §2.
2. **Moving magnets must emit temporal waves.** *Exact.* Any change in the magnetic overlap energy changes the clock-rate field, and that change spreads outward at light speed: δD ≈ 2GΔE/(c⁴r) near the source.
3. **Every level of the machine makes temporal waves**, from one chamber up to the finished Time Stasis Chamber. *Computed.*
4. **The passenger survives the wall chambers' swings.** *Computed.* The body is stretched by 10⁻²⁰ m, and the sound power driven into tissue is 10¹⁷ times below the medical-ultrasound limit (§5.4).
5. **Temporal charge from scalarization: mostly ruled out once the scalar's mass is included.** *Computed.*
   - In scalar–tensor gravity of the Damour–Esposito-Farèse type, dense matter scalarizes and acquires temporal charge by itself (§6), and the chamber re-solved in that theory gives three stable, converged designs (§7).
   - But GW170817 limits a scalar this strongly coupled to a range of about 20 m or less. At that range the scalar can't stay uniform inside the room, and all three designs put a tidal pull of 10¹⁴ g on the passenger (§8.2).
   - A screened room, 100 m across with β ≈ −275, can charge the room wall but nothing else, and it costs 3.4 Suns (§8.3).
   - The final hypothesis, a room in a second scalar vacuum, is 500× lighter than Option A and calm at rest. But anyone entering, leaving, or inside while it forms crosses its edge at about 10¹⁷ g (§8.7).
   - At the weak coupling observations allow, the chamber does not scalarize.
   - **Temporal charge cannot be derived in this family of theories; it stays an assumption. Option A remains the accepted design.**
6. **Wave optics in the chamber's own gravity work.** *Computed.* A crystal tuned unit by unit to the local wave behaves as in flat space, up to corrections of order 10⁻⁵ (§8.5).

---

## 2. Corrections to earlier text

These statements appeared in the explainer, the paper, this conversation, or the first version of this report, and they are wrong or overstated.

| Earlier statement | Correct statement |
|---|---|
| "In Einstein's relativity a temporal wave is stuck to whatever makes it" / "Einstein's theory says no" to time carrying its own ripple | Relativity has freely travelling temporal waves of the squeeze kind. Only the breathing kind is tied to energy and pressure (§3). |
| "Pure general relativity has no free temporal waves" (paper, Rule 4) | Same correction. |
| "Temporal charge is a new kind of matter" | It can be acquired by ordinary matter through scalarization, given one choice about gravity (§6). |
| Overlap emission computed for the research chamber (1.5 J, 2 Hz) | The new base chamber moves 1.6 × 10²² J per half-breath at 50 MHz (§5). |
| Gravity swings outside the chamber of ±2 × 10⁻²² at 10 m | Those numbers included a part no clock can measure. The measurable values are ±2 × 10⁻²⁶ at 10 m (§5). |
| "The Temporal Emitter gives 1–2× one chamber" | That was a single direction. Averaged over all directions it gives 2.66×, and 4.47× at the best radius (§5.3). |
| "Scalarization barely slows clocks (±15%)" | That held for solid stars. Around a hollow room the scalar factor supplies a slowing of 9–36× (§7). |
| A first set of scalar–tensor chambers (0.90 km, 0.217 Suns, etc.) | Withdrawn: a bug in how the room wall sources the scalar. |
| First version of this report: candidates at 15.8 m and 447 m | Withdrawn. The outer wall had the same bug as the room wall: its scalar source used the stress of the minimum-mass wall, not the actual, heavier wall. Fixed in `st-chamber.cjs` and `st-adaptive.cjs`; every number in §7 is from the fixed code. The 447 m design also turned out to be unstable. |
| First version of this report: a scalar range of "100 m–10 km" is allowed, and Candidate 3 removes the charge assumption | Wrong. GW170817 requires a range of ≲ 20 m for this coupling, and at any such range Candidates 1–3 are lethal to the passenger (§8). |
| Passenger swing of 3–5 × 10⁻¹⁶ "needs a survival check" | Checked: harmless by 17 orders of magnitude (§5.4). The 10⁻¹⁶ figure is the design target for the temporal-charge waves, not a survival limit. |

---

## 3. Temporal waves in plain relativity (*exact*)

### 3.1 The clock-rate field around a free clock

Take a freely falling clock and nearby clocks held at offset x. To second order in x, a held clock's rate relative to the free one is

  δD(x) = −½ R₀ᵢ₀ⱼ xⁱxʲ / c²

where R₀ᵢ₀ⱼ is the time–time part of spacetime curvature (Manasse & Misner 1963).

In empty space, Einstein's equations let this pattern travel at c on its own. The swing has size about ¼(ωr/c)²h.

### 3.2 Why the breathing kind needs energy

Average δD over a small sphere of radius r:

  ⟨δD⟩ = −(r²/6c²) R₀₀ = −(4πG r²/6c⁴)(ε + Σp)

In empty space ε + Σp = 0, so the average swing is zero. Some clocks speed up and others slow down by the same amount, and a breathing swing cannot cross empty space.

This holds for any shape, so it is stronger than Birkhoff's theorem. It is the time-dependent form of the static lapse identity Δα = (4πG/c⁴)α(ε + Σp).

### 3.3 Evidence

Pulsars are clocks. The NANOGrav 15-year data set reports evidence for correlated swings in pulsar timing that follow the angular pattern relativity predicts (the Hellings–Downs curve).

---

## 4. The magnetic overlap must emit (*exact*; numbers *computed*)

The overlap energy B₁·B₂/μ₀ is real energy, and field energy counts twice toward the clock source (ε + Σp = 2u). When the magnets move, the clock-rate field changes, and the change propagates outward at c.

For the research chamber (5,050 t, 1 T magnets, about 2 Hz motion), the overlap energy swings between −1.56 J and +1.43 J. That gives clock swings of ±3 × 10⁻⁴⁴ s/s at 1 m, falling as 1/r. The swing scales as B². *Script: `overlap-waves.cjs`.*

The rule of thumb is δD ≈ 2GΔE/(c⁴r). A ±0.001 swing at 1 m needs ΔE ≈ 6 × 10⁴⁰ J. That is a compactness of 0.002, which relativity allows, but the magnets must be metre-scale.

---

## 5. Every level, everything in flux (*computed*)

Scripts: `new-chamber-flux.cjs`, `flux-levels.cjs`, `flux-final.py`, `flux-passenger.cjs`.

### 5.1 How the swings are computed

- **Plain relativity:** the clock potential any observer can measure (the Bardeen potential), sourced by every joule.
  - Each sphere's γmc² and each spring's stored energy are tracked.
  - Spring stress is included as an upper bound inside the chamber.
- **Temporal-charge waves:** exact retarded (Liénard–Wiechert) sums over every charged sphere, at the Strong-Wave limit.

### 5.2 Results

The new base chamber is 5,050 t and breathes ±0.25 m at 50 MHz, with a peak speed of 0.26c. It moves 1.6 × 10²² J between motion and the magnetic springs every half-breath.

| Level | Plain relativity | Temporal charge |
|---|---|---|
| New base chamber | inside ±4 × 10⁻²² (≤ ±5 × 10⁻²¹ with stress); 10 m ±2 × 10⁻²⁶ | centre ±3.7 × 10⁻¹¹; 10 m ±2.5 × 10⁻¹²; travels as 1/r |
| Hyper Time Cube (pairs a sixth of a cycle apart) | centre cancels to ±2 × 10⁻²⁹ | centre ±1.2 × 10⁻¹⁴; 24 m ±4.8 × 10⁻¹²; 1 km ±1.4 × 10⁻¹³ |
| Temporal Emitter (all 12 together) | centre ±2.7 × 10⁻²⁴ | centre ±6.0 × 10⁻¹¹; 24 m ±1.9 × 10⁻¹²; 1 km ±2.8 × 10⁻¹⁴ |
| Temporal Laser (48 emitters) | stays with each emitter | focus at 24 m: ±6.7 × 10⁻¹¹ (47× one emitter); the same behind |
| Finished chamber (Option A) | inside lattice chambers ±10⁻⁸ to ±2 × 10⁻⁷ (≤ ±3 × 10⁻⁶ with stress) | ±2.3 × 10⁻⁶ (outer wall) to ±9.4 × 10⁻⁶ (room wall) |
| Passenger | ±3–5 × 10⁻¹⁶ from the wall chambers' own breathing | ≤ ±10⁻¹⁶ (room wall) |

The room-wall value of ±9.4 × 10⁻⁶ matches the paper's independent result exactly.

### 5.3 Geometry: do the parts fit? (*computed*)

Scripts: `emitter-geometry.cjs`, `laser-real-size.cjs`, `packing.cjs`.

A base chamber reaches 2.31 m from its centre at full breath, so it is 4.61 m across.

| Part | Problem | Resolution |
|---|---|---|
| Temporal Emitter | At a cube radius of 4.83 m its twelve chambers sit nearly a wavelength apart, so its wave is 2.66× one chamber's, not 12×. | **Use a 7 m cube radius:** 4.47× one chamber. The chambers fit (7.36 m between neighbours). The emitter is 18.6 m across. |
| Temporal Laser | Earlier modelled as 48 points on 3 m and 6 m rings. Real emitters are 18.6 m across. | **Hemispherical dish** of 48 emitters, 47.9 m from the focus by area; an explicit packing (`dish-packing.cjs`) touches at 48.1 m. 0.86× the old focus. 66 emitters (57.0 m dish) fully match it. Two flat touching rings (71 m and 90 m) give only 0.50×. The dish has no backward focus: behind it the intensity averages 2% of the focus (peak 19%), against a full mirror focus for flat rings. Eight dishes around one crystal must share a sphere of about 96 m radius, each then reaching 0.43× the compact focus. |
| Outer wall and reflector sheets | Sheets need λ/2 spacing (3 m at 50 MHz), but chambers are 4.61 m across. | **Wall units at 0.651 scale** (breathing ±0.16 m, peak 0.17c). The Strong-Wave wall mass doesn't change. The charge each kilogram needs falls to 0.81×. |
| Temporal Crystal | Hyper Time Cubes (14.3 m across) placed 2.818 m apart. | **Base chambers at 0.611 scale**, or Hyper Time Cubes at 0.197 scale (0.151 for the 18.6 m cube of the 7 m radius, the scale the toolkit uses). The scattering strength s = 5 stays the same assumption as before. |

### 5.4 The passenger (*computed*)

Script: `passenger-survival.cjs`. It is an exact sum over the roughly 10⁸ room-wall and inner-crystal chambers at their real 4.6 cm spacing, with every chamber breathing in step (the worst case).

| Quantity | Value |
|---|---|
| Clock swing in the passenger's space | ±4.1 × 10⁻¹⁶ (matches §5.2) |
| Tidal acceleration, head to foot (what a body can feel) | ±4.9 m/s², reversing 3.28 billion times a second |
| Resulting stretch of the body | ±1.2 × 10⁻²⁰ m, ten billion times smaller than an atom |
| Sound power driven into tissue | 4 × 10⁻¹⁴ W/m², 1.6 × 10¹⁷ times below the medical-ultrasound limit |
| Shift of the passenger's own clock per swing | ±2 × 10⁻²⁶ s |

The passenger survives.

---

## 6. Temporal charge from scalarization (*hypothesis*; solver *computed*)


### 6.1 Theory

Gravity has a scalar partner φ, and matter feels the metric A(φ)²g with A = exp(βφ²/2). Matter's coupling to φ is its temporal charge per mass:

  α = βφ,  and in the project's convention Q/m = α/2

- Far from dense matter, φ ≈ 0 and the charge vanishes, which satisfies Cassini.
- In dense enough matter, φ = 0 becomes unstable. φ grows by itself and the matter acquires order-one charge. This is called spontaneous scalarization (Damour & Esposito-Farèse 1993).

### 6.2 Solver check

For constant-density stars, the solver reproduces the published result: at β = −6, stars with compactness 0.33–0.61 scalarize, with whole-body Q/m up to 0.33. *Script: `scalarization.cjs`.*

| Case | Compactness | Whole-body Q/m | Local Q/m inside |
|---|---|---|---|
| β = −6 | 0.33–0.61 | ≤ 0.33 | ≤ 0.8 |
| β = −20 | 0.09–0.19 | ≤ 0.98 | ≤ 2.5 |
| β = −6, matter held in tension | 0.07–0.13 | ≤ 1.65 | ≤ 1.0 |

### 6.3 Observational status

> **Superseded by §8.1.** The window below was my reading and is wrong: GW170817 requires a range of ≲ 20 m for β ≲ −8.5.

- **Massless scalar.** Binary pulsars exclude β below about −4.3 to −5 (Freire et al. 2012), and recent pulsar timing closes the remaining neutron-star window (Zhao et al. 2022). A massless scalar with these β values is ruled out.
- **Massive scalar.** A mass m_s gives the scalar a range ħ/(m_s c). Beyond that range its force dies off exponentially. Matter smaller than the range can still scalarize, but matter much larger than the range cannot (Ramazanoğlu & Pretorius 2016).
- **The window the chamber can use (my reading of these papers; no paper maps this exact range):**
  - a range **between about 100 m and 10 km**, that is m_s ≈ 2 × 10⁻¹¹ to 2 × 10⁻⁹ eV;
  - longer than the chamber (≤ 30 m), so the chamber scalarizes;
  - shorter than a neutron star (12 km), so no star scalarizes, and binary pulsars and neutron-star collisions see nothing;
  - white dwarfs, the Sun and Earth are too diffuse to scalarize at any β used here (compactness ≪ 0.05).
  - The 50 MHz temporal waves carry 2 × 10⁻⁷ eV per quantum, well above m_s, so they still travel.
- **Cosmology.** For β < 0, the massless theory has a known instability on cosmological scales (Anson, Babichev & Ramazanov 2019). A scalar mass far above the Hubble rate, as here, is the usual remedy. This has not been checked for this exact range.
- **Not yet included.** The chamber solutions in §7 use a massless scalar. A range of 100 m changes them by roughly (R/range)², about 5–10%.

---

## 7. The Time Stasis Chamber re-solved in scalar–tensor gravity (*computed*)

> **Read with §8.** These designs use a massless scalar. With the mass that observations require, all three are lethal to the passenger (§8.2).


Scripts:
- `st-chamber.cjs`: the solver;
- `st-stable.cjs`: every solution at a given size, with its unstable-mode count;
- `st-candidates.cjs`: follows a stable branch to the target clock and verifies it;
- `st-adaptive.cjs`: an independent check;
- `st-branches.cjs`, `st-fill.cjs`: branch choice;
- `st-crystal-charge.cjs`: crystal charge coverage.

### 7.1 Method

- **Structure:** the same as Option A. A flat room, then the room wall, then the crystal with trapped waves (80% of the energy), then the outer wall. Walls are priced as before: the energy-condition minimum and the Strong-Wave mass.
- **Added physics:** the scalar field, sourced only by matter's trace (waves are trace-free); its force on matter; its own energy.
- **Walls:** each wall sources the scalar with the Israel stress of its **actual** mass.
- **Boundary conditions:** φ → 0 far away (the Cassini condition). Inside the room φ is constant, so the room is exactly flat.
- **Passenger's clock:** A(φ_room) × the gravitational lapse.
- **Check:** with the scalar off (β = 0), the solver reproduces Option A exactly: 0.008590 s/s, 0.2410 Suns, a 522.4-Earth room wall.
- **Stability:** the solver carries a static scalar perturbation alongside each solution and counts its sign changes. By Sturm's theorem, that count is the number of unstable scalar modes. Two checks pass:
  - at β = 0 it finds 0;
  - Option A's unscalarized structure at β = −6, −10 and −40 shows 1, 1 and 2 modes. That structure would scalarize, as theory predicts.
- **Wall charge:** a wall's charge need is the Strong-Wave edge value, computed with the real-size (0.651-scale) wall units of §5.3. In "self-charged" designs, a wall is made heavier until scalarization supplies all the charge it needs.
- **Material versus outside mass:** matter deep in the scalar well gravitates with A(φ) times its rest mass. The material you must assemble, ∫E/A(φ) dV, is therefore larger than the mass seen from outside. Both are shown.

### 7.2 Final designs

All three are converged: radius, mass and clock agree to four or more figures at 1,500 and 5,000 steps per decade. The independent adaptive integrator finds the same root. Each has 0 unstable scalar modes.

| | Option A (plain GR) | Candidate 1 | Candidate 2 | Candidate 3: self-charged |
|---|---|---|---|---|
| β | none | −40 | −10 | −40 |
| Crystal stress (radial, hoop); energy density s | −0.9, +0.9; 0.088 | −0.9, +0.9; 0.088 | −0.9, +0.6; 0.088 | −0.9, +0.6; 0.003 |
| Outer radius | 1,041 m | **21.8 m** | 25.3 m | 29.8 m |
| Mass seen from outside | 0.241 Suns | 0.0036 Suns | 0.0046 Suns | 0.0067 Suns |
| **Material to build** | 0.265 Suns | **0.046 Suns** | 0.061 Suns | 3.57 Suns |
| Room clock = scalar × gravity | 1 × 0.0086 | 0.038 × 0.224 | 0.028 × 0.306 | 0.109 × 0.079 |
| Unstable scalar modes | none (no scalar) | 0 | 0 | 0 |
| Largest 2Gm/(rc²) | 0.74 | 0.73 | 0.69 | 0.81 |
| Room-wall charge supplied by scalarization | 0% | 25% | 14% | **100%** |
| Outer-wall charge supplied by scalarization | 0% | 15% | 11% | **100%** |
| Crystal volume with Q/m ≥ 3 (inner units' need) | 0% | 84% | 4% | **99%** |
| Stored waves; fill time at 4 × 10⁴⁵ W | 3.0 × 10⁴⁶ J; 7.5 s | 1.4 × 10⁴⁴ J; 0.03 s | 9.7 × 10⁴³ J; 0.02 s | 2.0 × 10⁴⁴ J; 0.05 s |
| Laser chambers (if placed in the scalarized field) | — | ≥ 0.07 Earths | ≥ 0.25 Earths | ≥ 0.03 Earths |
| Room wall thicker by (Rule 4) | — | 0.67 m | 0.62 m | 0.52 m |

In Candidate 3 the outer wall sits deep in the scalar well (A ≈ 2 × 10⁻⁴). Two consequences:
- it is cheap seen from outside but expensive to build, which is where almost all of the 3.57 Suns goes;
- its clock runs slower than the room's.

Candidate 3 with the original full-size wall units comes out at 43.3 m and 0.87 Suns. Shrinking the units to fit (§5.3) lowers the charge each wall needs, but it moves the solution deeper into the well.

### 7.3 Which solution does a built chamber reach? (*computed*)

At each design's settings there can be more than one stable solution.

**Candidates 1 and 3 also have a "deep" solution.** It has a far slower room clock: 2 × 10⁻¹⁰ and 2 × 10⁻¹⁴ respectively. But it needs vastly more material:

| | Design solution | Deep solution |
|---|---|---|
| Candidate 1 | 0.045 Suns | 4.7 × 10⁵ Suns |
| Candidate 3 | 0.87 Suns* | 1.3 × 10⁹ Suns |

\*Full-size units. Both columns are the same at 1,500 and 5,000 steps.

A built chamber conserves its material, so it cannot reach a solution that needs 10⁷ to 10⁹ times more. The design solution is the only one available to it.

**Candidate 2** has only one scalarized solution at full power, and its unscalarized state is unstable there. So it scalarizes onto the design.

**Filling the chamber from empty** (`st-fill.cjs`) at fixed size shows the scalarized states being born and merging along the way. A full time-dependent fill has not been simulated.

### 7.4 What changes, and what doesn't

- **Clock slowing.** The scalar factor does most of the work. A(φ_room) = 0.028–0.11 supplies a factor of 9–36, and gravity supplies the rest.
- **Rule 4 (time is stiff).** Inside a scalarized region a clock's swing is α·δφ, so the 320,000× energy penalty becomes roughly 1/α².
  - The trapped waves then swing clocks ±0.007 to ±0.04 at the room wall, against ±9.4 × 10⁻⁶ before.
  - Blocking that down to 10⁻¹⁶ takes 32–34 e-folds instead of 25.3, which makes the room wall 0.5–0.7 m thicker.
- **Temporal charge.**
  - In Candidate 3 the charge comes entirely from the theory.
  - In Candidates 1 and 2 the walls still need an assumed charge of 4–9 times what scalarization supplies.
  - **The trade is material against assumptions.** Candidate 1 needs 0.046 Suns and keeps part of the charge assumption. Candidate 3 needs 3.6 Suns and drops the assumption.

### 7.5 Still open, and why

- **Coupled stability.** The mode count holds the metric fixed and assumes the holding mechanism holds the matter. A count that lets the metric respond as well is a refinement that has not been done.
- **Scalar mass.** All of §7 uses a massless scalar. A range of 100 m changes the designs by about 5–10% (§6.3).
- **The coupling function.** A = exp(βφ²/2) is a model chosen for small φ. These designs use βφ²/2 down to −8.6, far beyond any tested regime. Another function with the same small-φ behaviour would give different numbers.
- **Wave optics at real size.** §5.3 fixes the packing. Re-solving the crystal's multiple scattering with scaled units, and inside the curved, scalarized interior, is still to be done.

---

## 8. Second round: the scalar's mass, and what survives it (*computed*)

This round set out to close the four items in §7.5. Closing the scalar-mass item overturned §7's main result, so it comes first.

Scripts:
- `st-chamber.cjs` now takes a scalar mass (`globalThis.MS`, matched to the decaying Yukawa field outside) and a room radius (`LROOM`);
- `st-tidal.cjs`: tidal pull on the passenger;
- `st-screened.cjs`: screened-room requirements;
- `crystal-adiabatic.cjs`: crystal optics in curved space.

### 8.1 The scalar's range is set by GW170817, not by my "window"

**Correction.** §6.3's window of 100 m–10 km was my own reading, and it is wrong.

- **Strong coupling.** Kuan et al. (2023) model neutron-star mergers in exactly this theory (DEF coupling plus a mass). For coupling as strong as ours (β ≲ −8.5), GW170817 suggests a scalar mass m ≳ 10⁻¹¹ eV, that is a **range of about 20 m or less**. They call this bound suggestive: it comes from quasi-equilibrium sequences, not full merger simulations.
- **Pulsar timing** constrains only m ≲ 10⁻¹⁹ eV.
- **Massless-like scalars** (range far beyond merger separations) are limited by GW170817 to β ≳ −4.5, just above the scalarization threshold of −4.35.

### 8.2 A massive scalar tears the passenger apart in Candidates 1–3

- **Why.** With a mass, the scalar cannot stay uniform in the room: there ∇²φ = m²φ, so φ grows from the centre toward the wall.
- **Who feels it.** The passenger is ordinary matter and couples like everything else (α = βφ), so the passenger is pulled outward by c²α∇φ.
- **How strong.** The head-to-foot tidal pull grows as 1/range². Results from the full solver with the mass included (`st-tidal.cjs`):

| Range | Candidate 1 tidal pull | Candidate 3 tidal pull |
|---|---|---|
| 1,000 km | 4 × 10⁴ g | 2 × 10⁴ g |
| 2 km | 10¹⁰ g | 6 × 10⁹ g |
| 200 m | 10¹² g | 5 × 10¹¹ g |
| **20 m (GW170817 limit)** | **8 × 10¹³ g** | **6 × 10¹⁴ g** |

A survivable pull (≲ 1 g across the body) needs a range of 2 × 10⁸ m or more. For β = −10 to −40 that is excluded by GW170817. **Candidates 1–3 are therefore not survivable in any observationally allowed version of the theory.** Their structure, stability and branch results in §7 stand as mathematics, but not as a chamber anyone can ride in.

### 8.3 The way out that remains: a screened room (*requirements computed; not yet a full design*)

- **The idea.** Make the room many ranges across. Then φ dies away before reaching the passenger: φ(centre)/φ(wall) = x/sinh x, with x = room radius / range.
- **The cost.** The scalar factor no longer helps the passenger's clock (A ≈ 1 there), so gravity must do all the slowing. The structure is Option A rebuilt around the bigger room, which `st-screened.cjs` solves exactly.
- **Three more conditions:**
  1. The temporal waves must still travel outside. The 28 MHz far field must carry more energy per quantum than the scalar's mass, which forces a range above 1.7 m.
  2. Each wall must scalarize on its own. Its surface source must beat the mass, which is a linear threshold on the wall's tension factor t = 1 − 2S/σ. The dominant energy condition allows t ≤ 3.
  3. The passenger's residual tidal pull must be small.

| Room radius | Range (x = 21) | Waves travel? | Structure (exact) | Room wall scalarizes if | Passenger tidal (wall φ 0.3, β −40) |
|---|---|---|---|---|---|
| 7.3 m (Option A) | 0.35 m | **no** (mass 5.7 × 10⁻⁷ eV > wave quantum) | 1.04 km, 0.241 Suns | t ≥ 3.0 at β −40 | 190 g |
| 36 m | 1.7 m | yes, barely | 5.8 km, 1.21 Suns | t ≥ 15.8 at β −40; β ≤ −211 at t = 3 | 7.6 g |
| 100 m | 4.8 m | yes | 16 km, 3.35 Suns | t ≥ 20.6 at β −40; **β ≤ −275 at t = 3** | 1.0 g |

- **Is β ≈ −275 allowed?** Yes, as far as I can tell. With a range of 5 m, nothing in nature is dense enough to scalarize. It would take about 2 × 10²² kg/m³, far above a neutron star's core. No observation tests it, and the room wall would then carry Q/m ≈ |β|φ/2 ≈ 40, about what it needs.
- **The crystal and the outer wall cannot scalarize** in a screened design.
  - The crystal is far too dilute for a range of a few metres.
  - The outer wall is too thin for its 16 km radius: it would need |β|t ≈ 2 × 10⁵.
  - Their charge stays assumed.

**Net.** Under GW170817, scalarization can at best charge the room wall, at the price of a 100 m room and about 3.4 Suns (14× Option A). The wall amplitude φ also still has to be solved nonlinearly (two decoupled walls need a two-region solver). **Temporal charge remains the project's main assumption.** The first version of this report said Candidate 3 removed it; with the scalar's mass included, it does not.

### 8.4 The coupling function (*exact*)

- The commonly used alternative to A = exp(βφ²/2) is Mendes & Ortiz's A = [cosh(√3 βφ)]^{1/(3β)}. It behaves identically for small φ, but its charge saturates: α = tanh(√3 βφ)/√3, so |α| ≤ 0.577 and Q/m ≤ 0.29.
- With that coupling, scalarization supplies under 1% of any wall's charge need (32–133), whatever the design.
- So every scalar-supplied charge in §7 and §8.3 depends on the exponential form holding at large φ. No observation fixes that.

### 8.5 Wave optics inside the chamber's own gravity (*computed*)

- **The question.** In Option A the local wave frequency rises from 45 MHz at the outer wall to 3.28 GHz at the room wall. Each crystal unit is sized to its local wave, so what matters is how much the frequency changes across one wavelength: ε = |d ln f/dr|·λ/2π.
- **Result (`crystal-adiabatic.cjs`):**
  - ε ≤ 1.6 × 10⁻³ through the crystal, and 3.3 × 10⁻³ at worst, right at the room wall;
  - the mistuning across one unit cell is 0.3–1%;
  - the reflection caused by the gradient is ~ε² ≈ 10⁻⁵.
- **Conclusion.** A crystal tuned unit by unit to the local wave behaves as in flat space, up to corrections of order 10⁻⁵.
- **What remains.** The narrow resonance of a finished crystal (§7 of the paper) must be checked against the 1% cell mistuning next to the room wall. Grading the units within each cell removes it.

### 8.6 Coupled stability

This was not run. The designs it would apply to (Candidates 1–3) are ruled out by §8.2. It goes with the screened-room solver in the next step.

### 8.7 The final hypothesis: a room in a second scalar vacuum (*computed*)

Script: `bubble.cjs β,λ,shell`. It is a full-gravity static solution with a regular centre and a decaying field outside, plus a stability count.

**The idea.**
- The scalar's potential gets a second minimum: V = φ²(φ−φ_R)²/(2λ²φ_R²). Both vacua have V = 0, so no energy is negative anywhere.
- The room sits in the second vacuum, where φ = φ_R is uniform. The passenger feels no scalar force, and every clock there runs A(φ_R) times slower.
- Outside, φ = 0: our vacuum, with nothing for Cassini, pulsars or GW170817 to see.
- The bubble's edge is a domain wall. A matter shell (the room wall) holds it, because matter has lower energy where A is smaller.

**Result for β = −1000, range 0.14 m (scalar mass 1.4 × 10⁻⁶ eV):**

| Quantity | Value |
|---|---|
| Room clock | 0.00860 s/s = scalar 0.0094 × gravity 0.91 |
| Unstable modes | 0 |
| Shell needed | ≥ 2.1 × 10²⁴ kg/m³ (similar to Option A's room wall); 196 Earths of material |
| Mass seen from outside | 158 Earths = 4.7 × 10⁻⁴ Suns, **500× lighter than Option A** |
| Largest 2Gm/rc² | 0.18 |
| Shell stress from the scalar pull | 0.26 of the dominant-energy limit |
| Passenger at rest | head-to-foot pull 0.04 g |
| Can nature make one by accident? | No: φ = 0 destabilizes only above 5.5 × 10²⁴ kg/m³, and a bubble inside a neutron star would need a radius of 10⁵ km |
| **Passenger crossing the edge** | **head-to-foot pull 8.6 × 10¹⁶ g** |

**Why it fails anyway.**
- The passenger has to be in the second vacuum, and the field at the passenger's location starts in ours.
- A scalar field can't switch uniformly over a region larger than its range λ. The switch happens by a moving edge, so the edge must pass through the passenger: when getting in, getting out, or as the bubble forms around them.
- Across the edge, ln A changes by 4.75 over about λ. That gives a pull of c²·4.75/λ, which is about 10¹⁸ m/s² for any range that keeps the room calm at rest.
- The two conditions can't both be met. A survivable edge needs λ ≳ 10⁸ m. A calm room needs λ ≲ room radius/50.

**Gravity is different, which is why Option A works.**
- Gravity's slowing of the room is global. By the shell theorem, the room stays exactly flat while the chamber fills around the passenger, so the passenger never meets a gradient.
- A massless scalar has the same property, but observations allow it only at β > −4.35.
- At those β the chamber does not scalarize: `st-weak.cjs` finds no unstable mode and no scalarized state for Option A at β = −1 to −4.3.

### 8.9 Could gravitational waves cancel the edge's pull? The "Gravitational Stabilization Coupling" (*computed*)

Script: `stabilization-coupling.cjs`.

**The proposal.** The inverse of the base chamber: a central mass, with six smaller masses breathing in and out at 50 MHz on electromagnets. It would generate gravitational fields to cancel the pull at the bubble's edge.

| Quantity | Value |
|---|---|
| Tidal swing at the device's centre | ±8 × 10⁻²² s⁻². All six breathe together, so the centre cancels by symmetry. |
| Tidal swing 1 m off-centre | ±1.2 × 10⁻⁴ s⁻² |
| Gravitational-wave power | zero at quadrupole order, for the same symmetry reason. One pair alone radiates 10¹⁰ W. |
| Needed at the edge | a static 4.2 × 10¹⁷ s⁻², 3 × 10²¹ times the device |

**Why it can't work even at any strength.**
- The edge pulls along one axis only.
- Gravity in empty space, static fields and gravitational waves alike, is trace-free. This is the same theorem as §3.2, "breathing needs energy".
- So the most a perfect canceller could remove is two thirds of the pull. The remaining third is still 3 × 10¹⁶ g head-to-foot.
- Cancelling that third needs energy at the passenger's own location, about 1.7 × 10²⁶ kg/m³ inside the body.

The idea does not rescue the bubble. Option A does not need it, because its room never has a gradient to cancel.

### 8.10 The whole crystal pulsing in sync with its waves (*computed*)

Script: `crystal-pulse.cjs`.

**The proposal.** The whole Temporal Crystal breathes in step with its trapped waves, every layer at once, while the Hyper Time Cubes stay rigid. Only the spacing between cubes changes: d(t) = d(1 + ε cos 2ωt).

**Why the timing matters.**
- A trapped wave's frequency scales as 1/spacing, so this is parametric resonance, the Mathieu equation.
- The waves' push on the crystal swings at twice their frequency. Pulsing in step with that push pumps energy into the waves at the rate ε·ω·E.
- The same pulsing half a cycle out of step drains energy at the same rate.
- Pulsing at the wave frequency itself does nothing useful.

| Effect | Result for Option A (3.0 × 10⁴⁶ J of waves at 28.2 MHz) |
|---|---|
| **Pump**: replaces the lasers | Matching 4 × 10⁴⁵ W needs ε = 7.5 × 10⁻¹⁰. Each cell moves ±3 × 10⁻¹¹ m near the room wall, and the outer wall moves ±0.8 µm. |
| **Self-start**: no seed light needed | Starting from quantum zero-point noise (about 12 modes, 164 e-folds of energy), it fills in 7.5 s with ε ≈ 10⁻⁷ early on, throttled down to 7.5 × 10⁻¹⁰ as the crystal fills. |
| **Brake**: release on command | Draining in a time 1/(εω): 5.6 s at ε = 10⁻⁹, or 56 ms at ε = 10⁻⁷. |
| **Passenger** | The breathing is spherical, so by the shell theorem the room stays exactly flat, with no force anywhere in it. Only the room's overall clock rate swings, uniformly, by 8.6ε (±6 × 10⁻⁹ at laser power, at 56 MHz). Nothing changes outside the chamber, and no gravitational waves are emitted. |

**What it changes.**
- The pulsing crystal could stand in for the Temporal Lasers, but the owner keeps the lasers. Used as their companion:
  - Lasers at 4 × 10⁴⁵ W plus the crystal pumping at ε = 7.5 × 10⁻¹⁰ fill the chamber in 5.2 s instead of 7.5 s (dE/dt = P + εωE).
  - The same pulsing, out of step, is the chamber's brake and throttle.

**What it doesn't change.**
- The energy still has to be supplied, now as mechanical work by the crystal's holding mechanism.
- The crystal's scatterers still need their assumed temporal charge.

### 8.11 An emitter at the laser's focus, fired as the wave arrives (*computed*)

Script: `focus-emitter.cjs` (env `DISHR` sets the dish radius).

**The setup.** One more Temporal Emitter sits at the dish's focus and breathes out as each crest arrives. Model: the lab's scalar point sources, with all mutual coupling included exactly.

**How it couples.** The emitter trades energy with the passing wave in proportion to the dish's coupling to its own centre: g = 48·|sin kR/kR|.
- At R = 48.1 m, the dish is 16 half-wavelengths, so g ≈ 0.13 and almost nothing happens.
- Moving the dish to R = 49.5 m (16½ half-wavelengths) gives g = 0.93.

| Focus emitter (× one dish emitter) | Power it adds (in units of one emitter alone) | Forward beam |
|---|---|---|
| 1× | 2.8: its own 1, plus 1.8 from in-step interference (+185%) | ×1.06 |
| 4× | 16 + 7.4 | ×1.46 |
| 16× | 256 + 30 (+12%) | ×6.6 |

- The interference bonus is 1.85·b. It grows only linearly with the emitter's strength b, while the emitter's own power grows as b², so it matters only for a weak emitter.
- Half of whatever the focus emitter radiates goes back into the dish.
- Fired half a cycle the other way, the emitter becomes a sink. At most it can absorb g² = 0.86 of one emitter's power: about 1.7% of the beam. A point at the focus catches only the beam's round (monopole) part.
- **Contracting between cycles.** A smooth breath is best. A kick that expands and contracts within a fraction d of each cycle keeps less 50 MHz content (0.85× at d = 0.5, 0.57× at d = 0.3) and needs a peak speed of 0.26c/d, which reaches light speed at d = 0.26.

### 8.12 A gravitational crystal of "gravity chambers" around the Temporal Crystal (*computed*, plain relativity)

Script: `gravity-crystal.cjs` (env `STRESS` sets the fraction of relativity's stress limit).

**The proposal.** Wrap the finished chamber in a crystal of gravity chambers. A gravity chamber is the Gravitational Stabilization Coupling: a central mass with six masses breathing at 50 MHz.

**1. Its weight slows the room further, with no force.** By Birkhoff's theorem, a held shell outside the chamber slows every clock inside by the same factor.

| Gravity-crystal shell (at 90% of the stress limit, like Option A's crystal) | Mass added | Room clock | 1 h outside = |
|---|---|---|---|
| none (Option A) | — | 0.0086 s/s | 31 s |
| 1.1 km | 0.08 Suns (27,000 Earths) | 0.0053 s/s | 19 s |
| 1.6 km | 0.26 Suns | 0.0034 s/s | 12 s |
| 2 km | 0.39 Suns | 0.0029 s/s | 10.4 s |
| 3 km | 0.71 Suns | 0.0025 s/s | 8.8 s |

- At the full stress limit, 3 km gives 0.0023 s/s.
- Overall compactness rises to 0.87–0.94, below the thin-shell limit.
- It needs nothing beyond the project's existing assumptions: holding mechanisms and extreme densities.

**2. Breathing.**
- In sync: the breathing is spherical, so nothing changes anywhere (Birkhoff).
- Out of step: real gravitational waves. One pair of the original 833 t spheres radiates 1.1 × 10¹⁰ W. A single pair of 5 × 10²³ kg spheres (0.083 Earths each, 1.75 m apart) would match the Temporal Lasers' 4 × 10⁴⁵ W.

**3. Trapping real gravitational waves instead of temporal waves fails.** Stored gravitational waves would dig the well like the temporal waves, with no temporal charge needed. But mirror sheets of gravity chambers must re-radiate the stored strain (h ≈ 5 × 10⁻³ at the room wall, 1.3 × 10⁻³ at the outer wall):
- the room wall needs 5,000 Earths, 10× the temporal-charge wall;
- the outer wall needs 4 × 10⁵ Earths, 43× the temporal-charge wall;
- together, 1.2 Suns inside 1.04 km: 2M/R = 3.5, a black hole.
- Wall mass scales with the chamber's radius, so no size escapes this. Gravity's coupling is simply too weak to replace temporal charge in the walls.

### 8.13 A static gravitational crystal around the Temporal Mantle (*computed*, plain relativity)

Script: `gravity-shell-mantle.cjs`.

A held shell of mass around Temporal Crystal A and the Temporal Mantle, which reach about 19 m.

| Shell radius | Mass | Core clock, at 90% of the stress limit (100%) |
|---|---|---|
| 20 m | 0.0065 Suns (2,150 Earths) | 0.217 s/s (0.200) |
| 25 m | 0.0081 Suns | same |
| 40 m | 0.013 Suns | same |

- **The clock depends only on compactness, not size.** 2M/R reaches 0.953 at 90% of the stress limit, and 0.96 = 24/25 at the limit itself, the thin-shell bound. So 0.20 s/s is the floor for any static shell, and 1 h outside is 12–13 min inside.
- **The Mantle contributes nothing to the slowing.** Its own mass, about 10⁸ kg, is negligible, and its stored waves weren't solved for self-gravity at this scale. Inside the shell spacetime is flat, so the Mantle's resonance and timing work unchanged.
- **Lasers outside the shell are blueshifted** by 4.6–5× on the way in (50 MHz arrives as 230–250 MHz). Either the lasers go inside the shell, or the crystal is retuned.
- **Density:** about 10²⁴ kg/m³ for a 1 m thick shell, which falls under the existing extreme-density assumption.
- **Comparison with Option A:** Option A reaches 0.0086 s/s because its stored waves settle into Temporal Balance, slowing clocks layer by layer below what any single shell can do. A shell around Option A multiplies its slowing (§8.12).

### 8.8 Verdict on the scalar route

Every scalar–tensor route tested has been ruled out:

| Route | Outcome |
|---|---|
| Massless strong coupling | Excluded by pulsars |
| Massive, the range GW170817 requires | Passenger torn apart at rest (§8.2) |
| Screened room | Charges only the room wall, at 14× Option A's mass (§8.3) |
| Second vacuum | Passenger torn apart crossing the edge (§8.7) |
| Weak, allowed coupling | No scalarization (§8.7) |

So, within Damour–Esposito-Farèse-type scalar–tensor gravity and today's observations, **temporal charge cannot be derived. It remains an assumption about new physics**, and Option A, which assumes it, remains the design.

This is a stronger and better-supported statement than the original "temporal charge is a new kind of matter". It is now backed by the full search above, not by a single bound.


---

## 9. Exact, computed, hypothesis, open

| Item | Label |
|---|---|
| Temporal waves exist in relativity (squeeze kind travels; breathing kind needs ε + Σp) | Exact |
| Changing overlap energy emits temporal waves, δD ≈ 2GΔE/(c⁴r) | Exact |
| Swings at every level (§5.2) | Computed |
| Real-size emitter, laser dish, wall and crystal units (§5.3) | Computed (packing); scattering strength still assumed |
| Passenger survives the wall chambers' swings | Computed |
| Scalar partner of gravity; GW170817 needs range ≲ 20 m for β ≲ −8.5 | Hypothesis (constrained) |
| Scalarization of the chamber (Q/m up to about 13) | Exact, given the hypothesis |
| Candidates 1–3: converged, stable against scalar modes, branch fixed by material | Computed, but lethal with the required scalar mass (§8.2) |
| Screened room (100 m, β ≈ −275): room wall self-charged, 3.35 Suns | Requirements computed; wall amplitude open |
| Second-vacuum room: static, stable, 158 Earths, but the edge is lethal to cross | Computed: ruled out for a living passenger |
| Weak allowed coupling (β > −4.35): Option A does not scalarize | Computed |
| Crystal optics in curved space (ε ≤ 3.3 × 10⁻³) | Computed |
| Wall charge in Candidates 1 and 2 beyond scalarization (×4–9) | Still assumed |
| Holding mechanism, extreme densities, steering | Assumed (unchanged) |
| Coupled stability (screened room); coupling function at large φ (saturating forms give Q/m ≤ 0.29) | Open |
| Width of the crystal resonance against 1% cell mistuning at the room wall | Open (grade units within cells) |

---

## 10. Next steps

1. **Option A stays the accepted design**, with temporal charge assumed.
2. **If the scalar route is pursued:** build the two-region solver for a screened room, so each wall's scalar amplitude and stability are computed rather than assumed, and check whether a 100 m, β ≈ −275 room-wall charge is worth 3.4 Suns.
3. **Second-vacuum room:** computed in §8.7. It is ruled out for a living passenger and could serve only as an uncrewed clock-slowing vessel.
4. **Crystal:** check the finished crystal's resonance width against 1% cell mistuning, and grade the units if needed.
4. **Corrections.** Bring the explainer and the paper in line with §2, with the owner's approval before anything is published.

---

## Scripts

| Script | What it does |
|---|---|
| `overlap-waves.cjs [tesla]` | Overlap waves of the research chamber |
| `new-chamber-flux.cjs`, `flux-levels.cjs` | Chamber, cube, emitter and laser, with everything in flux |
| `flux-final.py`, `flux-passenger.cjs` | Finished chamber and the passenger's clock swing |
| `passenger-survival.cjs` | Tidal stretch and tissue sound power at the passenger |
| `emitter-geometry.cjs`, `laser-real-size.cjs`, `dish-packing.cjs`, `packing.cjs` | Real-size emitter, laser and unit packing |
| `scalarization.cjs β [tension]` | Scalarized stars |
| `st-chamber.cjs` | Scalar–tensor chamber solver with mode counting (run alone for the β = 0 check) |
| `st-stable.cjs "β,κ,λ,s,cap;…"` | Every solution against size, with unstable modes |
| `st-candidates.cjs c1,c2,c3` | Final designs: branch following, three resolutions, full bill (`UNIT=0.651` for real-size wall units) |
| `st-adaptive.cjs β,κ,λ,s,Ro,cap` | Independent adaptive check |
| `st-branches.cjs`, `st-fill.cjs` | Material of coexisting solutions; filling from empty |
| `st-crystal-charge.cjs` | Crystal charge coverage and material breakdown |
| `st-tidal.cjs` | Tidal pull on the passenger with a massive scalar |
| `st-screened.cjs` (`LROOM=…`) | Screened-room requirements: structure, wave propagation, wall thresholds |
| `crystal-adiabatic.cjs` | Wave optics in the chamber's own gravity |
| `bubble.cjs β,λ,shell` | Second-vacuum room: full-gravity static solution, stability, crossing pull |
| `st-weak.cjs` | Does Option A scalarize at observationally allowed β? |
| `gravity-shell-mantle.cjs` | Static held shell around the Mantle: the 24/25 thin-shell floor of 0.20 s/s |
| `gravity-crystal.cjs` | Gravity-chamber shell around the chamber: added slowing, gravitational-wave output, gravitational-wave mirror bill |
| `focus-emitter.cjs` | An extra emitter at the dish's focus: interference bonus, sink limit, kick timing |
| `crystal-pulse.cjs` | Whole crystal pulsing in sync with its waves: pump, self-start, brake, passenger |
| `stabilization-coupling.cjs` | Gravitational-wave canceller ("Gravitational Stabilization Coupling") |
| `st-scan.cjs`, `st-report.cjs`, `st-final-check.cjs`, `st-moderate.cjs`, `st-verify.cjs`, `st-converge.cjs`, `st-design.cjs` | Earlier search tools (results before the outer-wall fix are superseded) |

## References

- T. Damour and G. Esposito-Farèse, "Nonperturbative strong-field effects in tensor-scalar theories of gravitation", *Phys. Rev. Lett.* 70, 2220 (1993).
- F. M. Ramazanoğlu and F. Pretorius, "Spontaneous scalarization with massive fields", *Phys. Rev. D* 93, 064005 (2016).
- P. C. C. Freire et al., "The relativistic pulsar–white dwarf binary PSR J1738+0333 – II. The most stringent test of scalar–tensor gravity", *MNRAS* 423, 3328 (2012).
- J. Zhao et al., "Closing a spontaneous-scalarization window with binary pulsars", arXiv:2201.03771 (2022).
- H.-J. Kuan, K. Van Aelst, A. T.-L. Lam and M. Shibata, "Binary neutron star mergers in massive scalar-tensor theory: quasi-equilibrium states and dynamical enhancement of the scalarization", *Phys. Rev. D* 108, 064057 (2023), arXiv:2309.01709.
- R. F. P. Mendes and N. Ortiz, "Highly compact neutron stars in scalar-tensor theories of gravity: spontaneous scalarization versus gravitational collapse", *Phys. Rev. D* 93, 124035 (2016).
- T. Anson, E. Babichev and S. Ramazanov, "Reconciling spontaneous scalarization with cosmology", arXiv:1905.10393 (2019).
- G. Agazie et al. (NANOGrav), "The NANOGrav 15 yr data set: evidence for a gravitational-wave background", *ApJL* 951, L8 (2023).
- F. K. Manasse and C. W. Misner, "Fermi normal coordinates and some basic concepts in differential geometry", *J. Math. Phys.* 4, 735 (1963).
- J. M. Bardeen, "Gauge-invariant cosmological perturbations", *Phys. Rev. D* 22, 1882 (1980).
- B. Bertotti, L. Iess and P. Tortora, "A test of general relativity using radio links with the Cassini spacecraft", *Nature* 425, 374 (2003).
