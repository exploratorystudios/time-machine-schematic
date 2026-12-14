# Temporal mechanics report

*Temporal Field Lab · 10 December 2026 · replaces [the earlier temporal report](temporal-report.md) as the summary of where we stand*

**The goal:** clocks that run incredibly, noticeably slow (seconds to minutes lost per hour, not nanoseconds), with no black hole and no negative energy. Every layer may be held and driven by machinery. Only relativity's own limits apply.

**Latest result.** The Level 14 shell model reaches **0.009511 seconds per distant second** at a stationary clock with 16 stationary shells. The prescribed breathing variant reaches **0.008645 s/s on average**. The beam-fed crystal is a separate weak-field experiment with a much smaller clock effect.

This report treats **time itself as the object of study**. The main quantity throughout is the **clock rate**: how many seconds a clock ticks for each second of a distant reference clock. Masses, beams and crystals matter only through what they do to that rate.

---

## 1. The vocabulary of temporal mechanics

| Term | Symbol | Meaning |
|---|---|---|
| **Clock rate** | q = dτ/dt | Seconds ticked per distant second. 1 is normal, 0 is frozen. |
| **Lag** | D = 1 − q | The fraction of each second that is lost. Reported here in **s/h** (seconds lost per hour) or as the rate in **s/s**. |
| **Temporal field** | D(x) | The steady clock-rate landscape: where time runs slow and by how much. |
| **Temporal well** | — | A region where D is high: a place where time runs slow. |
| **Temporal wave** | δD = D − D̄ | The *swing* of the clock rate over time at a fixed place, on top of the steady field. |
| **Gravitational wave** | h_ij | A different thing: a ripple in spatial distances that travels freely. It does not directly change clock rates. |

**Temporal waves and gravitational waves are separate.** In general relativity a gravitational wave stretches space and leaves clock rates alone (in its natural frame, h₀₀ = 0). A temporal wave is a swing of the clock rate itself. The rest of this report keeps the two apart. Where a gravitational-wave formula was once used as a stand-in, that is said explicitly.

## 2. The laws we found

These are the rules that every experiment in the lab has run into. Together they are the core of the temporal mechanics we've worked out.

### Law 1: Compare proper time along each clock's path

`q = √[−gμν (dxμ/dt)(dxν/dt) / c²]`, with time `t` normalized to the distant reference. In a static weak field and at low speed, the lag is approximately `D = U/c² + v²/(2c²)`, where U is the positive depth of the Newtonian potential. Timing and frequency can matter by changing the distribution of energy and the clock's motion.

### Law 2: A static vacuum cannot have an isolated minimum of the clock rate

In the weak static limit, ∇²D = 0 in vacuum. The exact static vacuum lapse is harmonic with respect to the spatial metric. The minimum principle rules out an isolated clock-rate minimum in such a region. A flat, spherical cavity can have the same low rate throughout. In the exact shell model, Birkhoff's theorem fixes the vacuum exterior of a spherically breathing shell at fixed exterior mass.

### Law 3: Temporal waves average out (almost)

A swinging clock rate redistributes lag in time without adding to it at first order. Moving a mass toward and away from a clock makes large swings, but the average ⟨1/r⟩ = 1/a is unchanged. Two second-order effects survive:

- **Rectification.** The clock law is a square root, so a swing of amplitude A leaves a lasting extra lag of about **A²/4**.
- **Interference.** Temporal waves at the same frequency and in phase add before squaring, so N in-phase swings leave N² times the extra lag. Opposite phases cancel.

Both are real but small. In exact GR, a spring-held breathing shell at the stress limit gains +320 s/h over a still shell at its middle radius. That individual shell never beat the static comparison at its tightest radius.

### Law 4: Temporal waves come in two kinds, bound and free

Proper-time differences in general relativity follow from the spacetime metric and the chosen clock paths. In the lab's weak-field approximation, the near-field swing follows the moving sources:

- **Bound temporal waves** are the swings that follow moving masses around. They can't leave their source. Their field energy is
  ```text
  E_T = −(c⁴/8πG) ∫ ⟨|∇δD|²⟩ dV = ⟨U⟩ − U[ρ̄]
  ```
  This is negative: it is the part of the binding energy that sloshes back and forth. The base chamber holds **about −360 J** of it, against 1.7 × 10⁹ J of kinetic energy and 4.5 × 10²³ J of mass-energy. The swing is about 4 × 10⁻²³ at 4 m from the centre.
- **Free temporal waves** are swings that travel on their own. Pure GR has none. They need the scalar "breathing" mode of scalar–tensor gravity, and their energy is positive:
  ```text
  u = (2ω+3) c² w² A² / 8πG        (ω > 40,000 from the Cassini test)
  ```
  That is **320,012 times** the energy a gravitational wave of the same amplitude carries. Temporal waves are very stiff: for the same power their swings are **566 times smaller**.

**The free-swing limit.** A free temporal wave can't swing more than about **A ≈ 0.001** (3.5 s/h peak) before the energy in one wavelength collapses into a black hole. Its rectified lag is then only about 0.85 ms per hour. A Level 12 beam swing of 0.0185 would need 5.3 × 10⁵⁴ W, which is impossible.

**So temporal waves can't slow time by swinging.** They slow time through the **energy they carry**, which is the next law.

### Law 5: Energy is the source of the temporal field

Every kind of energy deepens the temporal field: mass, motion, pressure, magnetic fields and temporal waves. For radiation-like energy the active source is ρc² + 3p = 2u, so

```text
D(x) = (2G/c⁴) ∫ u(x′) / |x − x′| dV′
```

A beam of temporal waves slows time through the gravity of the energy it carries, not through its swing. Two results follow:

- **Interference redistributes energy.** The geometry, the source and the region integrated around the clock determine the slowing per watt.
- **Storage raises the energy near the clock.** A resonator can increase the time the energy stays in the region for a given incident power (Law 8).

### Law 6: The 0.2 s/s rate belongs to a single empty thin shell

For an isolated static shell with a flat interior the Israel junction conditions give a center rate q = √(1 − u), where u = 2GM/Rc². The surface dominant energy condition gives u ≤ 24/25 for that shell, so q ≥ 0.2 s/s. This bound is specific to the model and matter condition.

Every added stationary shell multiplies the rate inside by √[(1 − 2GM_out/Rc²)/(1 − 2GM_in/Rc²)]. Sixteen shells with radii doubling outward and 2GM_out/Rc² = 0.60 at each shell give q = √0.4 × (√(0.4/0.7))¹⁵ = **0.0095114 s/s**. Each vacuum region stays outside its own Schwarzschild radius. The largest pressure is 0.2225 of the surface energy density. A local radial perturbation test with fixed neighboring Schwarzschild masses and dp/dσ = 0.8 gives positive curvature at all 16 shells. Angular stability and a physical support mechanism remain open. [Static shell junctions and energy condition](https://arxiv.org/pdf/gr-qc/0211045#page=10).

### Law 7: Aligned motion multiplies the clock rate by 1/γ

Rings sliding at 0.3c on one another add their rapidities:

```text
γ = cosh(n · artanh 0.3),       rider's clock = (core clock) / γ
```

| Rings | γ | Rider at a 0.2 s/s core |
|---:|---:|---|
| 10 | 10.6 | 0.019 s/s |
| 13 | 27.9 | 0.0072 s/s |
| 18 | 136 | 0.0015 s/s |
| 25 | 1,147 | **1.7 × 10⁻⁴ s/s** (one second per 96 minutes of Earth time) |

Aligned motion maintains a steady rider rate. Adding tumbling changed the mean and introduced a swing in the tests:

- Turning a ring stack's frame on two axes: from 97.9 to 76 s elapsed per hour, with swings of up to ±146 s/h. One more aligned ring does better, with no swing.
- Spinning the stasis chamber's beam arrays around the crystal: **−94%**. Orbiting them: **−45%**. Both together: **−98%**.



### Law 8: Temporal crystals store temporal waves

A lattice with a hollow core can store scalar wave energy. The lab solves the Foldy–Lax multiple-scattering equations with a consistent outgoing phasor e⁻ⁱᵏʳ and an optical-theorem correction 1/α = 1/α₀ + ik/(4π). In the Level 13 default, the intensity displayed at the simple cubic core is about 199 times the bare focus. The energy gain that drives the clock estimate includes spatial gradients as well. [Foldy–Lax outgoing-wave conventions](https://link.springer.com/article/10.1007/s42985-024-00292-0).

**This is the largest assumption in the project** (see §5). The crystal works with scatterers of strength 5. Ordinary matter scatters temporal waves about 10²⁰ times more weakly, and at that strength the crystal does nothing (×1). The crystal stands for a material we don't know how to make.

### Law 9: There is no negative energy here

We checked carefully, because the bound-wave energy E_T comes out negative:

- That −360 J is **gravitational binding energy**, the same kind Earth has (about −2 × 10³² J). It has no local density and can't be collected. It also depends on bookkeeping: an equally valid split counts the field energy as positive.
- The total is always positive, by the positive mass theorem (Schoen–Yau 1979, Witten 1981).
- The free breathing mode's energy is positive while ω > −3/2, and Cassini measured ω > 40,000.
- The real negative energies present are quantum. Moving-mirror radiation (Fulling–Davies) from the chamber's fastest ball gives at most **−10⁻⁴⁵ W**, repaid within each cycle. Casimir energy at metre gaps is about **−10⁻²⁸ J/m³**. Both are 10³⁰–10⁴⁷ times smaller than anything else in the books.

No design here needs negative energy, and none makes any.

---

## 3. What each level taught us

### Levels 1–8: building up from the chamber

The base chamber follows the research archive exactly: scale s = 5, 4.61 m across, 5,050 t, with mirrored parts whose magnetic moments cancel.

| Level | Slowest clock (lag per hour) | What it showed |
|---|---|---|
| 1–3: chamber, cube, diamond network | 90–104 ps (riding a sphere, pure motion) | Breathing puts swings at the centre; steady rotation at fixed distance keeps it calm |
| 4: planet lattice | 3.45 µs | Depth starts to count |
| 6: planet ring | 52 µs | |
| 7: twelve-ring formation | 9.1 ms | |
| 8: hollow galactic formation | 304 ms | Its mass is set in suns, so planet mass doesn't matter |
| Rider on a chamber part at 0.25c / 0.75c | 114 s / ~20 min | Speed dominates everything at these scales |

Flipping the diamond network's second sublattice into antiphase is real (bonded cubes correlate at −0.98), but it **cancels** temporal waves rather than amplifying them.

### Levels 9–11: depth and aligned speed

- **Level 9, Einstein cluster.** Collision-free rings of orbiting units, one ring per radius. The hairy-ball theorem forbids a smooth flow of orbits on a single layer. Best result: 3,173 s/h at the centre.
- **Level 10, held well + ring stack.** A held ball at the stress limit (2,517 s/h in its cavity) with mirrored stacks of sliding rings. 10 rings: 98 s elapsed per hour. 18 rings plus a 10× mantle: **0.08 s elapsed per hour**.
- **Level 11, the three-axis stability shell.** Three mirrored stack pairs at 120° phase cancel the stacks' tide at the centre about 10⁷-fold. Held clocks at the centre are exactly steady.

### Level 12: temporal-wave beams

- A closed array can't oscillate its mass monopole or dipole, so the lowest swing it can make (the quadrupole) is mirror-symmetric. **It fires both ways.** Forcing a quiet back side costs strength: 75% remains at 2× the array radius, 1.9% at 100×.
- There are no temporal mirrors, because a mirror would need negative mass. Masses do act as **lenses**: the Level 10 ball focuses about 5,200× at 0.32 Hz.
- At a perfect focus the lag is about **1.5 P / (c⁵/G)**, whatever the frequency or wave type. Clocks are slowed in units of the Planck power, c⁵/G = 3.6 × 10⁵² W.

### Level 13: the temporal crystal

The Level 12 beam builds up at the core of a simple cubic crystal. The resonance trace shows how the stored energy changes with carrier frequency.

### Level 14: the time stasis chamber

In **Concentric shells · exact GR**, the held center clock and the distant clock use a shared time scale. Play advances one reference hour for a stationary shell model and one distant-time cycle for the breathing model. The outer shell pulsates in the 3D view, and the trace shows the center rate alongside the 0.01 s/s target. The breathing result averages proper time over the cycle using the outer Schwarzschild time as reference. At its tightest point its exterior compactness is 0.8571, and the peak pressure relative to surface energy is 0.6658. The trajectory is prescribed and the junction stress is solved for it.

**Clock-rate swing** colors the fixed-radius clocks that stay inside the breathing shell throughout the cycle. Their rates all share the same fractional swing in this time slicing. At the center, the rate ranges from 0.006291 to 0.010527 s/s around a mean of 0.008645 s/s. The exterior beyond the shell's full excursion stays steady. In the crystal view, the moving crests show the hypothetical scalar carrier. That model computes clock rates from its cycle-averaged stress and has no time-resolved metric solution.

#### Trapped radiation as the source of the well

The geometric-optics test replaces part or all of the shell energy with massless rays circulating in both directions in the layers. The isotropic distribution of tangential directions gives surface pressure pᵧ = σᵧ/2 with zero radial pressure. The junction calculation is exact for this idealized surface stress tensor. It takes the ensemble of rays as input. A resonant wave field that produces the tensor would require its own solution. [Einstein–Vlasov photon shells](https://arxiv.org/abs/1511.01290).

| Shell test | Elapsed on the held center clock per distant hour | Peak compactness | Local radial result |
|---|---:|---:|---|
| 16 stationary shells | 34.24 s | 0.6000 | Positive restoring curvature |
| 16 shells with 70% trapped radiation by surface energy | 34.24 s | 0.6000 | Positive restoring curvature with the modeled support |
| 8 shells made entirely of tangential radiation | 22.37 s | 0.8889 | Unstable equilibrium |

For the 70% case the total surface energy and pressure match the 16-shell baseline, so the redshift matches exactly. The support must provide tension up to 0.6824 times its own surface energy, with an assumed local response dpₛ/dσₛ = 0.95. The material and radiation conserve their surface energy separately under an infinitesimal radial perturbation. This gives a minimum dimensionless radial curvature R²V″ of +0.8005 and keeps each vacuum gap outside its local Schwarzschild radius. The calculation leaves angular stability and finite-thickness confinement open.

The unsupported radiation-only case has σᵧ ∝ R⁻³ under radial displacement. Its effective potential has negative second derivative at equilibrium, so a radial displacement grows. Numerical studies also find unstable modes in representative finite-thickness massless shells. [Radial stability of massless Einstein–Vlasov solutions](https://arxiv.org/abs/1708.07191).

The beam and shell experiments use different energy budgets. The beam brings in power, and its contribution depends on how long the energy remains near the clock. The radiation shells start with stored energy. In a driven resonator, stored energy scales as coupled power × residence time. The next calculation would have to solve for the trapped mode, the stress of its confinement, and how the changing metric moves the resonance. That would connect the scalar beam experiment to the shell result.

In **Beam-fed crystal**, the optimizer compares the current design with a shortlist of aperture shapes, phasings, lattices and carrier frequencies. Each design uses the same incident forward power before scattering. The calculation integrates the canonical scalar active stress T₀₀ + ΣTᵢᵢ over the same 31 m radius for each design, then ranks the surviving designs by their mean lag per watt. The tide check is the largest magnitude eigenvalue of the center's relative-acceleration tensor.

| Tested design | Clock lag over a distant hour at 10⁴⁷ W | Center tide | Passes the default 1.3183 × 10¹² s⁻² limit |
|---|---:|---:|---|
| Eight cylinders with arms, 49.94 MHz | 0.6448 s | 1.394 × 10¹² s⁻² | No |
| Eight cylinders with arms, 50 MHz and 2.814 m spacing | 0.6249 s | 1.336 × 10¹² s⁻² | No |
| Eight ring apertures without arms, 49.95 MHz | 0.6210 s | 1.3241 × 10¹² s⁻² | No |
| **Eight ring apertures without arms, 49.96 MHz** | **0.6194 s** | **1.3178 × 10¹² s⁻²** | **Yes, close to the limit** |
| Eight ring apertures without arms, 50 MHz | 0.5999 s | 1.262 × 10¹² s⁻² | Yes |
| Eight disk apertures without arms, 50 MHz | 0.5789 s | 1.222 × 10¹² s⁻² | Yes |
| Eight disk apertures with arms, 50 MHz | 0.1029 s | 1.594 × 10¹¹ s⁻² | Yes |
| Eight disk apertures, dark-core phasing | 0.05572 s | 4.882 × 10⁸ s⁻² | Yes |

The earlier claims that arms always improved slowing and that a beam reached 0.2 s/s came from the previous phase convention and power estimate. Phase and geometry can raise peak energy while making the integrated effect worse. The revised beam model runs only within a weak-field screen. **Find best under limits** applies the top eligible structure to the 3D view and opens the comparison so the trade-off is visible.

---

## 4. The slowest clocks we have

| Design | Clock rate | Lost per hour | Limited by |
|---|---|---|---|
| **Level 10, held well + 18 rings + 10× mantle** | **2.2 × 10⁻⁵ s/s** (0.08 s per hour) | 3,599.92 s | Ring count (no floor) |
| Level 14, 16 shells with breathing exterior (held center) | 0.008645 s/s mean (31.12 s per hour) | 3,568.88 s | Prescribed motion and corresponding junction stress |
| Level 14, 16 stationary shells (held center) | 0.009511 s/s (34.24 s per hour) | 3,565.76 s | Radial and stress checks within the spherical model |
| Level 14, 63 closer-spaced shells (held center) | 0.009945 s/s (35.80 s per hour) | 3,564.20 s | Same checks. Outer radius 209.1 m and mass 0.04476 solar masses for a 1 m inner radius |
| Level 9, Einstein cluster | 0.12 s/s | 3,173 s | Approximate orbit-stability limit of the model |
| Level 14, best eligible beam design at default limits | 0.9998280 s/s (3,599.38 s per hour) | 0.6194 s | Assumed scalar scatterers, incident power and center tide |

---

## 5. What we assumed, and where the numbers are soft

1. **Strong temporal scatterers.** The crystals use point scatterers of assumed strength 5. The real-gravity setting uses a much weaker coupling.
2. **Shell material.** Surface energy and pressure are determined by the junctions. The stationary radial check uses a local assumed equation of state. The model uses infinitesimally thin shells and leaves angular and nonlinear stability untested. The breathing shell's motion is prescribed.
3. **Beam power.** The default is 10⁴⁷ W of incident forward power at the model aperture, measured over a fixed finite plane. The coherent source, scatterer mass and supporting structure are omitted.
4. **Weak-field screen.** The beam model accepts a predicted center lag D ≤ 0.05. That screen determines where the lab reports a clock estimate. A horizon or stability test requires a self-consistent spacetime.
5. **Spatial integration.** The live search uses 600 angular directions and 36 radial nodes in a sphere around the core, omitting the unresolved interior of each point scatterer. Its tide limit applies at the center. Both lag and tide depend on the modeled sources and domain. A finer 1,200-direction, 56-node check of the leading designs gave roughly 1% differences in lag and preserved the trade-off at the default tide limit.

## 6. Open questions in temporal mechanics

1. **The second-order mean clock rate.** Rectification (slows clocks, ∝ δD²) and the gravity of temporal-wave field energy (same order) have never been computed together. Their sum is the true lasting effect of a temporal wave.
2. **The stasis chamber's own radiation.** Its gravitational-wave losses (a separate thing from temporal waves) haven't been computed.
3. **A physical temporal scatterer.** Is there any known matter or field configuration with strength near 1? If not, the crystal is a placeholder.
4. **A tide-free core.** Can an arrangement with arms keep the dark core's even energy shell, combining A's price with C's calm?
5. **Strong-field evolution.** For the beam model, specify matter and support stress and solve for consistent initial data. For the exact shells, test angular perturbations and coupled motion of their supports.
6. **Long-term stability** of the Level 9 cluster orbits and the Level 10–11 ring stacks.

---

## Sources

- Penrose (1965), gravitational collapse and singularities · Schoen & Yau (1979, 1983), positive mass and trapped surfaces from matter · Witten (1981), positive mass · Christodoulou (2008), *The Formation of Black Holes in General Relativity*
- Choptuik (1993) and Abrahams & Evans (1993), critical collapse · Brill & Hartle (1964), gravitational geons
- Brans & Dicke (1961), scalar–tensor gravity · Bertotti, Iess & Tortora (2003), the Cassini bound on ω
- Bičák & Žofka (2002), static cylindrical shells · Durnin (1987), scalar Bessel beams · Foldy (1945) and Lax (1951), multiple scattering
- Fulling & Davies (1976), radiation from moving mirrors · Ford & Roman, quantum inequalities
- Lab code: [viewer.js](viewer.js) (Levels 12–14), [temporal-crystal.js](temporal-crystal.js), [stasis-wave.js](stasis-wave.js), [stasis-shells.js](stasis-shells.js), [clock-designs.js](clock-designs.js) (held wells and ring stacks), [model.js](model.js) (base chamber)
