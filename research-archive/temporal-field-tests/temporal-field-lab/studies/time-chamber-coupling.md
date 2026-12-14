# Can a real Time Chamber scatter temporal waves? (2026-12-11)

The Temporal Crystal, the Reflectors and the Mantle all assume each unit scatters temporal waves at strength 5. This study asks what a real base Time Chamber can do, and whether other component mixes (masses, magnets, electromagnets) do better.

## Two ways a chamber can scatter
1. **By its weight (static).** A wave passing a mass is bent by the mass's well: s = k·GM/c². Same for every material (equivalence principle). Field energy counts through ρ+Σp = 2u, so as 2E/c².
2. **By ringing (resonant).** The wave makes the chamber breathe. The breathing re-radiates. Tuned to the wave, any unit can reach full strength, but only if its internal losses are tiny compared with what it re-radiates.
   - Radiated share per cycle, from the lab's own field normalisation and the virial source ½Ï:
     g = Γ_rad/ω = ε·(GM/c²)·k·sin²(kR)
     - ε = temporal force ÷ gravity for ordinary matter, at most 1.25e-5 (Cassini);
     - M = breathing mass-energy, R = radius of the motion (1.75 m, kR = 1.83).
   - Field energy sloshing in an electromagnet: g ≈ ε·(GE/c⁴)·k·(kR)²·sin²(kR)/32.
   - Loss ratio η = 1/(Q·g).

## What the full chamber needs (`lossy.cjs`, 4,738 units, Mirror Lasers, s = 5)
Each watt passes through the units about 2 million times, so losses compound:

| η | 1e-8 | 1e-7 | 3e-7 | 1e-6 | 1e-4 | 1e-3 |
|---|---|---|---|---|---|---|
| performance kept | 98% | 83% | 62% | 33% | 0.5% | 0.04% |

**Requirement: Q·g ≥ 10⁷.**
- The units also hold ringing energy: E_ring/E_wave ≈ 1.2e-3/g.
- Ring-up time ≈ 2e6/(ω·g).

## Component mixes (`chamber-parts.py`, 50 MHz)
| Base Time Chamber | g | Q needed | ring-up |
|---|---|---|---|
| Research chamber (6 Mass Spheres 5,000 t + 4 magnets 1 T) | 4.6e-26 | 2e32 | 4e15 yr |
| Mass Spheres only | 4.5e-26 | 2e32 | same |
| Magnets only (50 t of iron) | 4.5e-28 | 2e34 | ×100 worse |
| Magnet field energy alone, 1 T | 9e-48 | 1e54 | hopeless |
| All electromagnets, 45 T, sphere-sized | 4.6e-26 | 2e32 | field adds 1e-10 |
| Field alone, 1,200 T (record) | 7e-39 | 1e45 | |
| Field alone, 1e9 T (magnetar-class) | 5e-27 | 2e33 | equals ~5,300 t of mass |
| Superconducting cavity, 0.2 T | 9e-45 | 1e51 | |
| Dense held chamber, compactness 1e-6 (3e21 kg) | 3e-11 | 4e17 | 7 yr |
| Heaviest the 40 m structure holds (4e23 kg each, compactness 1.4e-4) | 3.8e-9 | 2.6e15 | 20 days |
| One chamber at the black-hole limit (1.4e27 kg) | 1.3e-5 | 8e11 | 9 min |

Best real Q, approximate:
- steel supports ~1e4;
- magnetic levitation ~1e8;
- cryogenic crystals ~1e10;
- superconducting cavities ~1e11.

## Findings
- **Only energy counts, not what carries it.** Masses and magnets are interchangeable joule for joule. A magnet's field at 1 T holds ~1e-21 of the Mass Spheres' energy. It takes ~1e9 T (magnetar-class) to equal them. Magnets earn their place as springs and drives (the holding mechanism), not as couplers. Masses (dense energy) are necessary; more magnets help only as more mass.
- **A real research chamber misses by about 10²¹** in Q: needed 2e32, best real 1e11.
- **Making the chambers heavier fails twice before it works.**
  - At the heaviest the structure can hold, it still needs Q ≈ 3e15 (26,000× beyond the best real resonator).
  - At that weight the units' plain mass already slows the core to about 1/3 s/s, more than the waves ever did.
- **The one-assumption version.** Keep the research chamber, and assume a material whose temporal coupling is ~2.7e16× gravity (2e21× the Cassini bound for ordinary matter). Then Q = 1e11 works (g ≈ 1e-4, ring-up ~0.06 s, ringing energy ~12× wave energy).
  - The same material would power the Temporal Emitters, so this one assumption replaces two.
  - For scale: electric force between protons is ~1e36× gravity.

# Temporal-charge Time Chamber (2026-12-11, direction (a))
Assumption: matter can carry a **temporal charge** q (kg-equivalent). It adds L = −q c² ψ, so a static charge makes ψ = −4Gq/(c²r), and the temporal force between charges is 4G q₁q₂/r². Ordinary matter: 4(q/m)² ≤ 1.25e-5 (Cassini).

## Reverse-engineering the research chamber (`charge-chamber.cjs`, `design-scan.cjs`)
- **Pattern.** Its three sphere pairs breathe a third of a cycle apart ("traveling"), so the total breathing cancels. It's a calm-centre design and emits no breathing wave. The new chamber breathes **in sync**.
- **Why breathing radiates at all.** Charge is conserved, so the breathing wave comes only from the chamber's size: monopole source = Q·k·j1(kR)·x.
  - Optimum kR = 2.08: R = 1.99 m at 50 MHz.
  - The research chamber (R = 1.75 m) is already at 96% of that.
- **Layout.** Exact model: charged spheres on radial springs, all mutual waves, radiation reaction. Lossless units reach the scattering maximum and energy balances (Im(1/α) = k/4π).

  | layout | springs | spray share |
  |---|---|---|
  | octahedron 6 | independent | 96% |
  | octahedron 6 | core-coupled | 99% |
  | **icosahedron 12** | **core-coupled** | **100%** |
  | cube 8 | core-coupled | 99.5% |

  "Core-coupled" means a central element resists total volume change. That lifts the in-sync breathing above the other modes.
- **Coupling.** g = 4(GQ/c²)(Q/M)k·j1². At the no-negative-energy edge, g ≈ kR·j1² ≈ 0.4, so loss Q ≥ 2.5e7. Magnetic levitation (~1e8) suffices: **magnets become the springs and the tuning.**

## Strong-wave law (`strong-wave.cjs`, 4e45 W operating point)
- **How strong the waves are.** Core ψ = 0.22.
  - 0–5 m: 26 units at ψ ≈ 0.12;
  - 5–11 m: 248 units at 0.064;
  - 11–20 m: 240 units at 0.004;
  - 20–46 m: 4,224 units at 0.00027.
- **What a unit must carry.** To re-throw a wave of strength ψ, it needs charge Q = |α|ψ/(σ k j1 x). Binding 2GQ²/R must not exceed its mass (no negative energy), so its **gravitating mass ≥ 2GQ²/(Rc²) ∝ ψ²**.

| stroke x | total mass | structure 2GM/Rc² | weight alone at core | inner ≤11 m | reflectors >20 m |
|---|---|---|---|---|---|
| 0.25 m | 1,770 Earths | 0.34 | collapses the clock (Φ=1.23) | 1,755 | 1.45 |
| 0.5 m | 442 Earths | 0.085 | 0.62 s/s | 439 | 0.36 |
| 1 m | 110 Earths | 0.021 | 0.92 s/s | 110 | 0.09 |

**Reading.**
- The outer Temporal Reflectors are cheap as real temporal-charge chambers.
- The inner crystal is heavy. The parts strong enough to steer the core's waves weigh enough that their own temporal well rivals or beats the waves' 0.952.
- Units must be heavy everywhere (≥ ~2e20 kg even for reflectors), because the mass is what anchors the charge. Their charge-to-mass ratio is modest: ~3 for inner units, ~2,000 for reflectors.

Caveats:
- Strokes near 1 m (kx ≈ 1) push the linear model.
- The units' own gravity bending the waves is not yet included.
- Neighbouring units should alternate the sign of their charge, so their held temporal fields cancel. The scattering ∝ q² is unaffected.

# Mass-budget redesign (2026-12-11)
**Fit-to-gap correction.** A chamber must fit the gap to its nearest neighbour (45% of it; breathing radius 60%, stroke 40%, stroke ≤ 0.5 m). Mass grows ~1/size⁵. With this rule, today's 4,738-site layout would need 9,200 Earths (2GM/Rc² = 1.8, a black hole). It cannot be built from real chambers.

**Search (`budget-lib.cjs`, `mass-sculpt2.cjs`, `mass-trim.cjs`).**
- Exact symmetric solve on a 1.4 m grid to 40 m (2,403 symmetric sets).
- Scored on the lab's clock-lag integral (28 radial nodes × one 1/48 wedge). Mass comes from the Strong-Wave Law.
- Cross-checked against the exact lab: lag within 3%, mass within 2%.
- Lessons:
  - Scoring by energy at the centre point alone is misleading: the search learns a needle-sharp spike.
  - Strict budgets from step one box the search in, because bare lasers need ~4e50 W.

**Verified design (`charged-chamber-sites.json`).**
| | value |
|---|---|
| chambers | 5,094 (36 inside 11 m: 12 at 5.9 m, 24 at 8.4 m; 120 at 11–20 m; 4,938 beyond 20 m) |
| clock lag per watt | 4.0e-48 (assumed-strong design: 1.2e-47) |
| power for the 0.952 wave effect | 1.2e46 W (3× the assumed-strong design) |
| mass | 358 Earths (inner 36 chambers: 213) |
| 2GM/Rc² | 0.069, no horizon |
| weight alone at the core | 0.78 s/s |

**Trade-off.** Trimming the step-50 design: removing chambers saves mass slowly and costs clock lag quickly. Budgets of 1–10 Earths only reach bare-laser performance (~4e50 W).

**Open.**
- Weight and waves combined exactly (roughly 0.74 s/s).
- Strokes beyond 0.5 m: the inner mass falls as 1/stroke².
- The chambers' own gravity bending the waves.
- Steering-lattice chambers in the weak edge field.

# Three follow-ups (2026-12-11, later)

## 2. Long strokes, done exactly (`stroke.cjs`, `stroke-table.cjs` → `stroke-table.json`)
- **Speed.** The breathing surface's peak speed is k·x in units of c. The 0.5 m stroke at 50 MHz already moves at 0.52c; a 1 m stroke would need 1.05c.
- **Exact source.** The s-wave a breathing charged sphere sends out at frequency nω is C_n = 2⟨cos nθ · j0(nkR(θ)) · √(1−Ṙ²/c²)⟩. The √ is the moving charge's clock factor. This is the exact retarded solution, with no small-stroke expansion.
- **Overtones are a loss.** A plain sine stroke radiates at 2ω, 3ω, … and that power leaves the structure.
  - At 0.5 m the loss is η = 0.35 of the scattered power at every pass. The chamber can afford ≤ 1e-7.
  - Sine strokes are fine only below ~0.3 mm, where the mass bill grows ~1e6×. That is impossible.
- **Pure-tone strokes.** The holding mechanism shapes R(θ) with 20 extra overtone terms, solved by Newton so that C_2…C_20 vanish.
  - Works to η < 1e-8 up to ~0.4–0.5c peak speed.
  - Fails above that: the overtones can't be cancelled.
- **Field energy peaks at the smallest radius.** So the mass bound is m ≥ 2GQ²/(R_min c²). The old model used the mean radius.
- **Best unit per room size.** The mass factor k·b²·R_min, exact vs the old model:
  - 0.48–0.74 × the old value (the old model was optimistic by ~1.4–2×).
  - It saturates for rooms beyond ~2.3/k (2.2 m) because of the speed limit.
- **Conclusion.**
  - Longer strokes don't help. The earlier "1 m stroke → 4× lighter" was the linear model running past c.
  - The sculpted design's honest mass is **700 Earths** (inner 11 m: 400), not 358.

## 1. Weight and waves together (`gravity.cjs` → `gravity-charged-chamber-sites.json`)
- **Potential.** The chambers' masses (exact pure-tone strokes) make a Newtonian potential U, summed over all 5,094 units.
  - The 372 units above 0.05 Earths are explicit; the rest form a spherical profile.
  - Core U = 0.374, lasers U = 0.132.
- **Clock.** First post-Newtonian lapse √(1−2U+2U²) = 0.73 s/s from weight alone at full power. U = 0.37 is past where the expansion is trustworthy: √(1−2U) gives 0.50.
- **Waves in that gravity.**
  - Static weak gravity is a medium of index n = 1+2U, so every path gains phase 2k∫U dl.
  - It is computed exactly along every straight path: lasers→units, unit↔unit, →lag samples, →52 m flux sphere. Analytic line integrals are used for heavy units.
  - The flat-space check reproduces the lab's 4.008e-48 exactly.
- **Result: the flat design falls out of tune in its own gravity.**

| power | mass | weight alone | wave lag per watt vs flat |
|---|---|---|---|
| ×1 (1.19e46 W) | 700 Earths | 0.729 | ×1.7e-5 |
| ×0.15 (1.8e45 W) | 105 | 0.946 | ×4.2e-5 |
| ×0.01 (1.2e44 W) | 7 | 0.996 | ×1.6e-4 |
| ×0.001 (1.2e43 W) | 0.7 | 0.9996 | ×0.017 |

- **Why.** The structure stores each watt for ~2e6 passes and already lost 95% at 1 cm of position error. The chambers' gravity shifts wave phases by radians across it.
- **Weight vs waves.** The weight the chambers must carry slows the core more than the waves do: 0.27 vs 0.048 at full power. About 105 Earths of chamber mass alone already gives 0.946.

## 3. Hyper-Focusing Lattice from real charged chambers (`focus-wall.cjs`)
- **Where the lattice sits.** Its chambers face the waves at the ball's edge (20.72 km, focus 10^7.78), where the waves are weakest.
  - Energy density there: 4.8e33 J/m³, 1/60,000,000 of the core.
  - Local frequency: only **34 MHz**. The waves blueshift ×88 on the way in, reaching 3 GHz at the being.
  - Wave swing there: ψ = 8.9e-5.
- **Wall.** A sheet of chambers at half-wavelength spacing (4.4 m) reflects at every angle.
  - Each chamber re-throws f = kψ_i d²/(2π) and carries the exact pure-tone mass.
  - **2.8e8 chambers, 4.4e-5 Earths each.** Total 12,000 Earths = **0.037 Suns**, 1.2% of the 3 Suns of wave energy.
  - Their weight at the being: U = 0.0026.
- **Relativity's own floor.** Anything holding the edge pressure u/3 over that radius needs ≥ pR/(2c²) per area (dominant energy condition): **≈0.5 Suns**. So the chambers fit inside the wall's unavoidable mass and are not the limiting cost.
  - That 0.5 Sun wall deepens the edge lapse from √(1−0.429) to √(1−0.506).
  - Being: 0.00858 → ≈0.0080 s/s.
- **Storage and power.**
  - The lab's assumed 5.15 ms storage means a 2.7% loss per reflection (1.05e50 W).
  - Real chambers at η ≈ 1e-7 store for 23 minutes: **≈3.9e44 W**, 270,000× less, with a 23-minute fill.
- **Other focus settings.**
  - 10^6: 2.66 km, 95 MHz at the wall, 0.013 Suns of chambers vs a 0.064 Sun floor.
  - 10^4: 0.27 km, 300 MHz, 0.0043 vs 0.0068.
- **Open.**
  - A control law for steering on R/c = 69 µs. The chambers' own response is ns-fast.
  - The central chamber has to coexist with 3 GHz waves. Their swing at the core is only ψ ≈ 0.008, below the base chamber's own 0.216.
- **Uniform retune.** Builders can rescale everything for a uniform potential (equivalence principle), so I let them subtract any uniform U0 and kept only the variation. Best case:
  - ×0.026 of flat at ×0.01 power;
  - ×0.0005 at ×0.1.
- The variation of U across the chamber, not its average, breaks the tuning.
- To stay in tune untouched, the phase spread 2k·ΔU·L must stay ≲ 0.01 rad. That means ΔU ≲ 2e-4, i.e. under ~0.5 Earths of chambers. At that mass the Strong-Wave Law allows only ~3e-5 of wave lag.
- **Next.** Sculpt *in* the chambers' own gravity: iterate the masses → potential → phases → design. Even then, at equal mass, weight out-slows the waves ~5×.
