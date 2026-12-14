# Temporal report

The experiment I want to run is simple to describe. Turn a source on, let the disturbance leave the machine, and measure what it does to a distant clock. Then turn the source off and watch the tail arrive. If the clock loses time, measure how much it is behind after the disturbance has passed. The target is still **0.01 seconds on the test clock per reference second**, without forming a black hole.

**Level 12 has two experiments.** The chamber array calculates a near-field clock-rate disturbance around twelve moving chambers. It evaluates every point against the source positions at the same model time. The emitted-pulse experiment computes a separate, finite scalar wave packet with propagation at light speed and an explicitly hypothetical clock coupling. Calling the original near-field picture a fired beam got ahead of the math.

## What I built and why

I started from the research chamber with its central magnet, three orbiting electromagnets, and six heavier moving bodies. The part worth carrying forward was the timing of the motion. Mirrored parts, controlled phase offsets, and changing orbit orientations give us ways to tune what happens at one clock while suppressing the response at another. That gives us a way to change what a probe measures by rearranging and retiming the same masses. [Chamber research archive](../../rotating_chambers_research_archive/rotating_chambers_temporal_fields_report.html)

The lab grew from nested chamber and planetary geometry into several tests of different mechanisms. The chamber stops being a good guide once its spinning rider and its fixed probes get lumped together. The rider mostly tests kinematic time dilation. The fixed probes test the gravitational pattern and its changing magnetic-energy contribution in the chamber models. Levels 9–11 explored deeper gravitational wells and orbiting or supported riders. I kept those clocks alongside Level 12 so we have a way to compare the size of a real slowdown with the size of a drive-induced fluctuation. [Temporal Field Lab](index.html)

I checked whether a different arrangement could beat the cube before trying to steer a disturbance. In the eight-chamber placement test, the research cube gave **17.82 attoseconds of central lag per hour**. A tighter fixed cube gave **25.90**, and a square antiprism at the same 0.20 m minimum envelope clearance gave **27.29**. Packing explains most of the gain. At matched clearance, the antiprism’s geometry adds about **5.3%** over the tighter cube. [Geometry tests](../temporal-geometry.cjs)

For Level 12, I used a twelve-vertex icosahedron with small radial strokes and two-axis rocking. I solved for drive phases at 0.60 Hz that favor the clock on the X axis and suppress the leading response at two off-axis clocks, while constraining low-order changes near the center. Then I swept 54 frequencies with those same stroke coefficients. That tests how the geometry responds to a change in frequency. Optimizing the individual stroke phases again at every frequency would be a separate experiment. [Phasing and sweep calculation](../temporal-geometry.cjs)

In the sweep, a held clock’s leading gravitational lag comes from the Newtonian potential. Writing $q=d\tau/dt$ for the clock rate and $D=1-q$ for its fractional lag, the quantity plotted in the field is $\Delta D$.

```text
ΔD(x,t) = (G/c²) Σᵢ mᵢ [1/rᵢ,drive(x,t) − 1/rᵢ,off(x,t)]
```

The drive-off array keeps the underlying rocking and chamber motion. The subtraction isolates what turning on the radial strokes changes. Positive ΔD means additional lag at that probe. The field, well, and trace visualize this calculation. The magnetic and mechanical drive would need to be included in a self-consistent source model. [Level 12 field sampler](chamber-beam.js) · [Weak-field gravity and radiation](https://ned.ipac.caltech.edu/level5/March01/Carroll3/Carroll6.html)

| Experiment | Result | What the clock is compared with |
| --- | --- | --- |
| Level 12 research array, 60,600 tonnes, 0.32 Hz, reversed phase | The inside clock loses an extra **5.64 × 10⁻²¹ s per hour**. The outside clock gains **1.18 × 10⁻²¹ s per hour**. | The same probe with the radial drive off |
| Level 12 bench array, 484.8 kg and 2.90 m across, same settings | **2.26 × 10⁻²⁵ s of extra lag per hour** at the inside clock, or **6.27 × 10⁻²⁹ s/s** of slowdown | The same bench probe with the radial drive off |
| Level 10, supported well presets | **36 s elapsed per reference hour**, or **0.01 s/s** | The modeled distant clock |

The bench result rescales the prescribed research trajectories in mass and length while retaining their timing. It uses a weak-field scaling factor of $(M_\mathrm{bench}/M_\mathrm{research})/(L_\mathrm{bench}/L_\mathrm{research})=4\times10^{-5}$. The Level 10 target comes from the static gravitational lapse in its held cavity, or from multiplying a shallower cavity’s lapse by the top rider’s $1/\gamma$. The modeled support and ring motion are assumptions. The full-stress cavity preset has an outer radius of about **5.66 AU**. [Frequency data](clock-rate-sweep-data.js) · [Held-well and rider model](clock-designs.js)

## How the views stay in sync

In the [3D viewer](index.html), choose **Formation level → 12 · Chamber beam array**. **Emitted pulse** starts with **Fire pulse** and stops after one shot, leaving the receiver clocks at their final offsets. **Chamber array** shows the original icosahedron near field. The **Clock benchmarks, sweeps, and model notes** section holds the older tables and the Level 10 presets.

The field, trace cursor, and receiver clocks now share one timeline within each Level 12 experiment. Earlier, the field followed the simulation phase while a separate button took a snapshot of the average rate and ran the comparison independently. The frequency chart and table still summarize the near-field sweep over 50 seconds. The clock faces beside the 3D field integrate the live rate over the selected interval.

Each clock accumulates its own proper time using $\tau_i(t)=\int_0^t q_i(t')\,dt'$. The code integrates rate differences directly to preserve precision. Changing the emitter geometry, timing, frequency, or coupling resets the experiment so that the clock histories use the same setup as the field. Selecting another receiver keeps the current time and changes which clock is drawn. The general clock benchmarks keep their average-rate playback in the analysis section. [Viewer and clock playback](viewer.js)

## What an emitted beam would have to do

There are two questions worth running side by side. First, what radiation actually comes out of a driven chamber array under known physics? Second, what would a distinct temporal field do **if** a particular propagation law and clock coupling were true?

For the first question, I would calculate a conserved source that includes the masses, the fields, and the stresses and energy in the mechanism driving them. In weak-field general relativity, the retarded solution uses the source at $t-|\mathbf{x}-\mathbf{x}'|/c$. The outgoing radiative part of that solution gives us a beam pattern to measure. A magnetic geometry can contribute through the electromagnetic stress-energy and through the motion it causes. The drive and its reaction forces belong in the same calculation. [Retarded weak-field equations](https://ned.ipac.caltech.edu/level5/March01/Carroll3/Carroll6.html)

I would send a finite burst and place receivers at two or more ranges, with additional receivers at the same ranges off-axis. In the propagation model, the change must reach each receiver at the corresponding light-travel delay. Far-zone measurements would show the angular pattern, polarization, and outgoing energy flux. For clock readings, I would model both the receiver’s own proper time and a timing link that exchanges light pulses with a reference clock. A timing-link response can depend on the baseline and the direction of the wave. The comparison should record how much proper time each clock actually accumulates as well as when each pulse arrives. [Spacecraft Doppler response to gravitational radiation](https://ntrs.nasa.gov/citations/19770033817)

For the second question, the easiest model to test is a hypothetical dimensionless scalar $\psi$, launched by a finite aperture with a finite pulse envelope. Start with a massless wave traveling at $c$ and declare the clock coupling separately. One benchmark is the Bessel solution, with transverse profile $J_0(k\rho\sin\theta)$, where $k=2\pi f/c$. Its first zero has radius $2.4048/(k\sin\theta)$. At a 30° cone angle that gives **717,000 km at 0.32 Hz** and **11,500 km at 20 Hz**. A one-meter first-zero radius in this particular model would take about **229 MHz**. These are radii for the ideal solution. The visualization would compute a finite beam from its actual aperture and pulse and show where the benchmark stops matching. The chamber array’s source strength and clock coupling to such a field are open questions. [Durnin’s scalar beam solutions](https://doi.org/10.1364/JOSAA.4.000651)

The emitted-pulse simulation uses ideal point emitters arranged in a disk, two coplanar rings, or three rings stacked into a short cylinder. At an observation point outside the sources, emitter $j$ contributes a delayed spherical wave with distance $r_j$ and amplitude coefficient $a_j$. Let $w$ be the pulse envelope, zero before switch-on and after switch-off, and let $d_j$ be the emitter's launch delay.

```text
ψ(x,t) = Σⱼ (aⱼ/rⱼ) w(t − dⱼ − rⱼ/c) cos[2πf(t − dⱼ − rⱼ/c)]
```

To make the fronts reach the focus together, use $d_j=(R_\mathrm{max}-R_j)/c$, where $R_j$ is the path from emitter $j$ to the focus. This uses the same timing principle as a phased aperture. The viewer shows both sides of the aperture since the ideal point sources radiate both ways. [Emitted-pulse solver](emitted-pulse.js)

### What the emitted-pulse tests measured

The default shot is a 50 MHz, four-cycle burst from the flat disk, with emission times chosen for a 24 m focus. The carrier wavelength is about **6.00 m**. The first arrival is **42.49 ns** at the near-axis receiver, **82.52 ns** at the focus, **80.12 ns** at the off-axis receiver, and **141.52 ns** at the far-axis receiver. The off-axis receiver is farther from the aperture center than the focus, but the shortest delayed path to it comes in from the near edge. First arrival and maximum coherent overlap are distinct events.

The table compares **peak squared envelope at the focus divided by peak squared envelope 7 m off axis**. Every run uses the same summed emitter amplitude and a four-cycle pulse. The clock column gives the residual lag at focus under the assumed square-root law.

| Aperture | Emitters | Contrast at 25 MHz | Contrast at 50 MHz | Contrast at 100 MHz | Residual lag at 50 MHz |
| --- | ---: | ---: | ---: | ---: | ---: |
| Flat disk | 113 | 1.31× | 2.44× | 61.8× | 2.56 ps |
| Coplanar rings | 48 | 1.37× | 2.98× | 97.8× | 2.54 ps |
| Short cylinder | 72 | 1.51× | 5.33× | 16.3× | 2.15 ps |

The short cylinder gave the largest contrast at **50 MHz**, and the coplanar rings gave the largest at **100 MHz**. The disk gave the greatest absolute focal amplitude at all three tested frequencies. The large 100 MHz ratios at this off-axis position come from a small signal there. A full transverse scan is needed to measure the beam width and sidelobes, and a comparison at fixed radiated power would need a separate normalization.

Timing mattered most for the short cylinder. At 50 MHz its focal lag under the square-root law was **2.15 ps** with delay focusing and **0.0692 ps** when all emitters fired together. Frequency changed the available exposure time as well as the spatial pattern. The focused disk gave **5.12 ps at 25 MHz**, **2.56 ps at 50 MHz**, and **1.28 ps at 100 MHz** because the four-cycle pulse gets shorter as the carrier frequency rises. A frequency test at fixed exposure time would answer a different question. [Emitted-pulse solver](emitted-pulse.js)

The cylinder here is an arrangement of emitters. The exact Einstein–Rosen cylindrical-wave solution instead uses symmetry along the cylinder and gives a useful benchmark for **radial** propagation. A static relativistic cylinder is a different solution again, characterized by its stationary gravitational field. To test real focusing by a material cylinder, specify a finite source or lens and compute its outgoing field under the relevant equations. Light can provide the phase and timing reference for that comparison. A new clock coupling needs its own physical evidence. [Einstein and Rosen on cylindrical gravitational waves](https://www.math.tecnico.ulisboa.pt/~jnatar/nonarxivpapers/Einstein_Rosen.pdf#page=7) · [Bičák and Žofka on static cylindrical shells](https://arxiv.org/abs/gr-qc/0206013)

With the linear coupling, the full four-cycle pulse integrates to zero excess lag after it passes. The square-root coupling yields the residuals in the table. The field pulse is identical when switching between these clock laws.

### A new check on the clock coupling

The earlier hypothetical square-root clock law gives a useful bound on this experiment. Suppose a clock sees a pure sinusoid with amplitude $A$ and follows $q=\sqrt{1-2A\cos(\omega t)}$, normalized so its unexposed rate is 1. The weak-amplitude mean lag is $A^2/4$. The cycle-average rate is even and concave as a function of $A$, so its lowest value occurs at the real-valued limit $A=1/2$. At that limit the rate is $\sqrt{2}|\sin(\omega t/2)|$, with an average of $2\sqrt{2}/\pi\approx 0.9003$. That is about **3,241 seconds elapsed per reference hour**, compared with the target of 36 seconds. Two equal-frequency components can change the local amplitude through their relative phase, and distinct frequencies can produce beats. A waveform with a sustained offset, or a different coupling, would need its own physical model and test. [Existing square-root benchmark](../temporal-geometry.cjs)

## How I would move the experiment forward

1. **Use the finite scalar pulse as the benchmark for the sourced calculation.** Compare its front, receiver arrival times, and integrated offsets with the calculation for a conserved, driven chamber source. Use fixed color scales across receiver positions and report real field amplitudes and timing observables separately.
2. **Try geometries that steer the measured signal.** Compare the closed icosahedron with two staggered open rings and a flat hexagonal array. Hold mass, stroke allowance, and input energy fixed within each comparison. At 0.32 Hz the light-speed wavelength is about **937,000 km**, vastly larger than the 14.48 m research array. I would test whether any geometry improves directional contrast at range and check the absolute clock effect alongside the contrast ratio.
3. **Optimize for what we actually want a clock to do.** Sweep frequency and phase with in-phase, reversed-phase, and uncoordinated drives as controls. Record the maximum rate swing, mean rate during exposure, and residual elapsed-time difference after the pulse. A large swing, a large timing-link shift, and a large accumulated slowdown are three different results. Keep the Level 10 36-second clock as a comparison benchmark and use the drive-off case for each beam receiver’s baseline.
4. **Check energy and collapse as part of each model.** Track the source and support energy, field energy, and outgoing flux. Use weak-field calculations where their assumptions hold. For a strong-field candidate, test constraint-satisfying initial data and follow the evolution for trapped surfaces and instability. The spherical compactness check used by the held-well model applies to that model. The same number alone cannot certify an open, asymmetric, driven structure. [Critical behavior in relativistic collapse](https://arxiv.org/abs/gr-qc/0001046)

The scalar visualization now tests how emission timing and an assumed clock law affect the readings. The next physical milestone is to calculate a propagating signal and a timing observable directly from the chamber’s conserved source.
