// Design history: every earlier design, collapsed, with the best clock it recorded, what it taught and why
// it was replaced, ending at the accepted Option A. The numbers are the results recorded at the time; most
// predate the 2026-12-11 ground-truth audit and were not all rechecked (the page says so).
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Page } from "@/components/app-shell";
import { Callout } from "@/components/ui/callout";
import { Card } from "@/components/ui/card";
import { PlotView } from "@/plot";
import type { PlotSpec } from "@/plot/contract";
import { plotDefById } from "@/research/plots";
import { topicById } from "@/research/registry";
import { ResearchPlot } from "@/research/ui/research-plot";

export const Route = createFileRoute("/history")({ component: HistoryPage });

interface Design {
  id: string;
  name: string;
  when: string;
  /** Seconds a clock loses per hour against a clock far away, as recorded. */
  lag: number;
  /** Whose clock: one held still (a passenger could sit there) or one riding a moving part. */
  clock: "held" | "rider";
  result: string;
  taught: string;
  replaced: string;
  topic?: string;
  plot?: string;
}

const DESIGNS: Design[] = [
  {
    id: "time-chamber",
    name: "The original Time Chamber (Level 1)",
    when: "2026-12-10",
    lag: 9.0e-11,
    clock: "rider",
    result: "90 ps lost per hour, by a clock riding a sphere",
    taught:
      "Speed slows a clock more than the chamber's weight does. The research chamber's pairs travel a third of a cycle apart, so its breathing cancels outside.",
    replaced:
      "By the breathing base chamber: the same parts, charged, with the pairs in sync so the waves add instead of cancelling.",
    topic: "time-chamber",
    plot: "time-chamber-ten-parts",
  },
  {
    id: "time-cube",
    name: "Time Cube (Level 2)",
    when: "2026-12-10",
    lag: 1.04e-10,
    clock: "rider",
    result: "104 ps per hour on a sphere",
    taught:
      "Eight chambers at a cube's corners. Breathing changes every distance to the centre at once, so it puts waves at the centre (12.6% wobble).",
    replaced: "Waves only move lag around in time; the mean barely grew.",
    topic: "time-cube",
    plot: "time-cube-corners",
  },
  {
    id: "time-network",
    name: "Time Network of cubes (Level 3)",
    when: "2026-12-10",
    lag: 9.8e-11,
    clock: "rider",
    result: "98 ps per hour",
    taught:
      "56 cubes on a diamond lattice, second sublattice flipped: the flip is real (bonded cubes −0.98 correlated) but cancels waves rather than amplifying them.",
    replaced: "No lever left at this scale: depth and speed set the slowing, not arrangement.",
    topic: "time-cube",
    plot: "six-cube-network",
  },
  {
    id: "time-planet",
    name: "Time Planet and the planetary lattice (Levels 4–5)",
    when: "2026-12-10",
    lag: 3.45e-6,
    clock: "held",
    result: "3.45 µs per hour at the planet",
    taught:
      "Weight slows clocks; the slowest clock is always inside the mass or against it. No arrangement projects a hot spot onto a far point.",
    replaced: "Microseconds per hour, and growing it means more mass in less room.",
    topic: "time-planet",
    plot: "layered-lattice-cutaway",
  },
  {
    id: "time-ring",
    name: "Time Ring and Twelve-Ring formation (Levels 6–7)",
    when: "2026-12-10",
    lag: 9.1e-3,
    clock: "held",
    result: "52 µs per hour (one ring) → 9.1 ms per hour (twelve rings)",
    taught: "Surrounding a clock is the only way to focus lag onto it.",
    replaced: "Still milliseconds; collisions between planet-sized units capped the packing.",
    topic: "time-ring",
    plot: "level-7-formation",
  },
  {
    id: "galactic",
    name: "Galactic formation (Level 8)",
    when: "2026-12-10",
    lag: 0.304,
    clock: "held",
    result: "304 ms per hour in a hollow galaxy",
    taught: "Its depth is set in Suns, not in what the units are made of.",
    replaced: "A galaxy's mass for a third of a second per hour.",
    topic: "ring-array",
    plot: "l8-scene-3d",
  },
  {
    id: "einstein-cluster",
    name: "Einstein cluster (Level 9)",
    when: "2026-12-10",
    lag: 3173,
    clock: "held",
    result: "3,173 s per hour at the centre (clock 0.12 s/s)",
    taught:
      "In relativity nested layers multiply: each slows every clock inside it. Depth grows as (R/core)^¼, with no horizon at any finite size.",
    replaced:
      "Cost: 2.3 × 10¹¹ Suns even with planet-lattice units. Not modelled: whether lanes stay stable over many laps.",
    topic: "held-structures",
    plot: "i3d-natural-orbit-scene",
  },
  {
    id: "held-well",
    name: "Held well and ring stacks (Levels 10–11)",
    when: "2026-12-10",
    lag: 2517,
    clock: "held",
    result: "2,517 s per hour in the cavity (0.30 s/s); 3,502 s per hour riding 10 rings",
    taught:
      "A ball held at relativity's stress limit floors a cavity at about 0.2–0.3 s/s. Speed on top multiplies, but only for a rider.",
    replaced: "A stationary passenger must be carried forward in time without riding anything.",
    topic: "held-structures",
    plot: "lattice-release-scene",
  },
  {
    id: "laser-crystal",
    name: "Temporal Laser into a crystal core (Levels 12–14)",
    when: "2026-12-10",
    lag: 171,
    clock: "held",
    result: "core 0.952 s/s at 4 × 10⁴⁵ W (171 s per hour) with the reflector structure",
    taught:
      "Storing energy is the only lever; aim and lenses add nothing. A hot spot at the core is the worst place for it and is tidal.",
    replaced:
      "Floored at 0.2 s/s by the holding limit, and it puts the passenger in the waves. Its scatterer strength (5) was assumed against 5 × 10⁻²⁰ for real mass.",
    topic: "temporal-crystal",
    plot: "l13-crystal-map",
  },
  {
    id: "rings-of-chambers",
    name: "Nested rings of chambers",
    when: "2026-12-11",
    lag: 3567,
    clock: "held",
    result: "0.0091 s/s at 8,495 Suns",
    taught: "Wave energy stored around the passenger, not at them, slows a calm room evenly.",
    replaced:
      "Removed on request: it was concentric shells, not temporal-wave engineering, and enormously heavy.",
  },
  {
    id: "option-a",
    name: "Option A: the Time Stasis Chamber (accepted)",
    when: "2026-12-11",
    lag: 3569,
    clock: "held",
    result: "0.0086 s/s at 0.241 Suns, 1.04 km: 31 s inside per hour outside",
    taught:
      "Stored waves around a calm room, held by a load-bearing crystal in Temporal Balance: 19× smaller and 15× lighter than waves alone.",
    replaced: "Current design.",
    topic: "time-stasis-chamber",
    plot: "chamber-cutaway-clock-rate",
  },
];

function HistoryPage() {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const spec = useMemo<PlotSpec>(() => {
    const pick = (c: Design["clock"]) => DESIGNS.map((d, i) => ({ d, i })).filter(({ d }) => d.clock === c);
    const held = pick("held");
    const rider = pick("rider");
    return {
      id: "history-progress",
      title: "Best recorded clock per design",
      dims: 2,
      axes: {
        x: { label: "design, in the order tried", range: [0.5, DESIGNS.length + 0.5] },
        y: { label: "time a clock loses per hour", unit: "s", scale: "log", range: [1e-11, 1e6] },
      },
      series: [
        {
          kind: "line",
          label: "Progress",
          x: DESIGNS.map((_, i) => i + 1),
          y: DESIGNS.map((d) => d.lag),
          opacity: 0.35,
        },
        {
          kind: "points",
          label: "Clock held still (a passenger could sit there)",
          x: held.map(({ i }) => i + 1),
          y: held.map(({ d }) => d.lag),
          size: 9,
        },
        {
          kind: "points",
          label: "Clock riding a moving part",
          x: rider.map(({ i }) => i + 1),
          y: rider.map(({ d }) => d.lag),
          size: 9,
        },
        { kind: "hline", label: "A whole hour (a stopped clock)", y: 3600 },
      ],
      provenance: "agent-generated",
      note: "Recorded results at the time each design was tried; numbers 1–11 match the list below.",
    } as PlotSpec;
  }, []);
  return (
    <Page
      title="Design history"
      description="Every design we tried on the way to the Time Stasis Chamber: what it reached, what it taught, and why it was replaced."
    >
      <Callout tone="warn">
        These are the results recorded when each design was tried. Most predate the 2026-12-11 ground-truth
        audit, which found that every wave-based part rests on assumed temporal charge and that the early
        gravity searches never reached full gravity. They show the path, not checked results; the{" "}
        <Link to="/machine" className="underline">
          current machine
        </Link>{" "}
        is the checked one.
      </Callout>
      <PlotView spec={spec} height={360} outliner={false} properties={false} />
      <ol className="flex flex-col gap-2">
        {DESIGNS.map((d, i) => {
          const topic = d.topic ? topicById.get(d.topic) : undefined;
          const def = d.plot ? plotDefById.get(d.plot) : undefined;
          const current = d.id === "option-a";
          return (
            <li key={d.id}>
              <Card className={current ? "border-good/50" : undefined}>
                <details
                  open={!!open[d.id]}
                  onToggle={(e) => {
                    const isOpen = (e.currentTarget as HTMLDetailsElement).open;
                    setOpen((o) => (o[d.id] === isOpen ? o : { ...o, [d.id]: isOpen }));
                  }}
                >
                  <summary className="flex cursor-pointer flex-wrap items-baseline gap-x-3 gap-y-1 p-4">
                    <span className="w-6 text-right tabular-nums text-ink-muted">{i + 1}.</span>
                    <span className="font-semibold text-ink">{d.name}</span>
                    <span className="text-sm text-ink-muted">{d.result}</span>
                  </summary>
                  <div className="flex flex-col gap-2 px-4 pb-4 pl-13 text-sm">
                    <p>
                      <span className="font-medium text-ink">What it taught: </span>
                      <span className="text-ink-muted">{d.taught}</span>
                    </p>
                    <p>
                      <span className="font-medium text-ink">
                        {current ? "Status: " : "Why it was replaced: "}
                      </span>
                      <span className="text-ink-muted">{d.replaced}</span>
                    </p>
                    <p className="text-xs text-ink-muted">
                      Tried {d.when}
                      {topic && (
                        <>
                          {" · "}
                          <Link
                            to="/research/$topic"
                            params={{ topic: topic.id }}
                            className="text-accent hover:underline"
                          >
                            {topic.title}
                          </Link>
                        </>
                      )}
                      {current && (
                        <>
                          {" · "}
                          <Link to="/machine" className="text-accent hover:underline">
                            The Machine
                          </Link>
                        </>
                      )}
                    </p>
                    {open[d.id] && def && <ResearchPlot def={def} height={420} about={false} />}
                  </div>
                </details>
              </Card>
            </li>
          );
        })}
      </ol>
    </Page>
  );
}
