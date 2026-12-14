// The clock ledger: where the passenger's 0.0086 s/s comes from. Every rate here is read live from the
// exact static GR solve the lab ships (calmChamberData: each part alone, the whole chamber at 21 fill
// levels), so nothing is re-derived or rounded by the app.
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Page } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { clockSentence } from "@/machine/ui";
import { PlotView } from "@/plot";
import type { PlotSpec } from "@/plot/contract";
import { plotDefById } from "@/research/plots";
import { ResearchPlot } from "@/research/ui/research-plot";
import { loadResearch, research } from "@/tm/runtime";

export const Route = createFileRoute("/machine/ledger")({ component: LedgerPage });

interface Calm {
  inventory: Record<string, number>;
  fills: number[];
  fillRates: number[][];
  alone: Record<string, number[]>;
}

function useCalm(): Calm | null {
  const [d, setD] = useState<Calm | null>(null);
  useEffect(() => {
    let live = true;
    loadResearch().then(() => live && setD(research<Calm>("calmChamberData")));
    return () => {
      live = false;
    };
  }, []);
  return d;
}

/** The room clock at a fill level, interpolated between the solve's 21 fill levels as calmChamber does. */
const roomAt = (d: Calm, fill: number) => {
  const x = fill * (d.fills.length - 1);
  const i = Math.min(d.fills.length - 2, Math.floor(x));
  const t = x - i;
  return (d.fillRates[i]?.[0] as number) * (1 - t) + (d.fillRates[i + 1]?.[0] as number) * t;
};

const CHAIN: { part: string; name: string; does: string }[] = [
  {
    part: "base-chamber",
    name: "Base Time Chamber",
    does: "breathes and launches a wave: ±2.5 × 10⁻¹² at 10 m",
  },
  {
    part: "hyper-cube",
    name: "Hyper Time Cube / Emitter",
    does: "twelve chambers in step: 4.47× one chamber's wave",
  },
  {
    part: "temporal-laser",
    name: "Temporal Laser",
    does: "48 emitters on a dish bring their peaks together at a 2.6 m focus",
  },
  {
    part: "temporal-crystal",
    name: "Temporal Crystal",
    does: "stores the beam: ~217× the bare beam's energy in its core",
  },
  { part: "mantle", name: "Temporal Mantle", does: "echoes in step: ~40× the clock drag per watt" },
  {
    part: "reflectors",
    name: "Temporal Reflectors",
    does: "99.96% of the waves come home: 12,500× per watt",
  },
  {
    part: "outer-lasers",
    name: "Eight Temporal Lasers",
    does: "fill the store: 3 × 10⁴⁶ J in about 7.5 s at 4 × 10⁴⁵ W",
  },
  { part: "stored-waves", name: "Stored temporal waves", does: "the energy digs the temporal well (Rule 3)" },
  {
    part: "stasis-core",
    name: "Stasis Core",
    does: "the calm room reads the well's depth with no force and no tide",
  },
];

function LedgerPage() {
  const d = useCalm();
  const [fill, setFill] = useState(1);
  const rate = d ? roomAt(d, fill) : null;
  const bars = useMemo(
    () =>
      d
        ? [
            { label: "Nothing built (a clock far from everything)", rate: 1, part: undefined },
            { label: "Outer wall alone", rate: d.alone.outer?.[0] ?? 1, part: "outer-wall" },
            { label: "Load-bearing crystal alone", rate: d.alone.crystal?.[0] ?? 1, part: "load-crystal" },
            { label: "Room wall alone", rate: d.alone.wall?.[0] ?? 1, part: "room-wall" },
            { label: "All the structure, waves off", rate: d.inventory.off_clock ?? 1, part: undefined },
            {
              label: "Stored waves alone (if something held them)",
              rate: d.alone.waves?.[0] ?? 1,
              part: "stored-waves",
            },
            { label: "Everything, filled", rate: d.inventory.room_clock ?? 1, part: "time-stasis-chamber" },
          ]
        : [],
    [d],
  );
  const fillSpec = useMemo<PlotSpec | null>(() => {
    if (!d) return null;
    const x = d.fills.map((f) => 100 * f);
    return {
      id: "ledger-fill",
      title: "The room clock as the store fills",
      dims: 2,
      axes: {
        x: { label: "store filled", unit: "%", range: [0, 100] },
        y: { label: "room clock rate", unit: "s/s", scale: "log", range: [0.005, 2] },
      },
      series: [
        {
          kind: "line",
          label: "Passenger's clock (exact solve at 21 fill levels)",
          x,
          y: d.fillRates.map((r) => r[0] as number),
        },
        {
          kind: "points",
          label: `Now: ${(100 * fill).toFixed(0)}% full, ${rate?.toPrecision(3)} s/s`,
          x: [100 * fill],
          y: [rate ?? 1],
          size: 9,
        },
      ],
    } as PlotSpec;
  }, [d, fill, rate]);
  const profile = plotDefById.get("calm-room-rate");
  const lo = Math.log10(0.005);

  return (
    <Page
      title="The clock ledger"
      description={
        <span className="text-xs">
          <Link to="/machine" className="text-accent hover:underline">
            The Machine
          </Link>{" "}
          / where the passenger's 0.0086 s/s comes from, read live from the exact general-relativity solve
        </span>
      }
    >
      <Card className="flex flex-col gap-3 p-5" data-ledger-fill>
        <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
          <span className="text-3xl font-semibold tabular-nums text-ink">
            {rate ? `${rate.toPrecision(3)} s/s` : "…"}
          </span>
          <span className="text-sm text-ink-muted">{rate ? clockSentence(rate) : "loading the solve…"}</span>
        </div>
        <label className="flex items-center gap-3 text-sm text-ink-muted">
          Store filled
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={fill}
            onChange={(e) => setFill(Number(e.target.value))}
            className="flex-1 accent-(--accent)"
          />
          <span className="w-12 text-right tabular-nums text-ink">{(100 * fill).toFixed(0)}%</span>
        </label>
        <p className="text-sm text-ink-muted">
          Empty, the chamber's own weight already slows the room to 0.55 s/s. Each step of filling digs the
          well deeper; the last few percent do the most, because the rate falls roughly geometrically.
        </p>
      </Card>

      <Card className="flex flex-col gap-3 p-5" data-ledger-bars>
        <h2 className="font-semibold text-ink">Each part's share</h2>
        <p className="text-sm text-ink-muted">
          The room clock with each part on its own, then together. Bars are on a log scale (each step is ×10).
          The parts do not simply multiply: general relativity is not linear, and the parts press on each
          other. Their weights alone give 0.55 s/s; the stored waves bring it to 0.0086.
        </p>
        <ul className="flex flex-col gap-2">
          {bars.map((b) => {
            const w = Math.max(0, Math.min(1, -Math.log10(b.rate) / -lo));
            return (
              <li
                key={b.label}
                className="grid grid-cols-[minmax(0,17rem)_1fr_5.5rem] items-center gap-3 text-sm"
              >
                {b.part ? (
                  <Link to="/machine/$part" params={{ part: b.part }} className="text-accent hover:underline">
                    {b.label}
                  </Link>
                ) : (
                  <span className="text-ink">{b.label}</span>
                )}
                <span className="h-3 rounded-full bg-surface-sunken">
                  <span
                    className="block h-3 rounded-full bg-accent"
                    style={{ width: `${b.rate >= 1 ? 0 : Math.max(1, 100 * w)}%` }}
                    title={`slowdown ${(1 - b.rate).toPrecision(3)}`}
                  />
                </span>
                <span className="text-right tabular-nums text-ink">{b.rate.toPrecision(3)} s/s</span>
              </li>
            );
          })}
        </ul>
      </Card>

      {fillSpec && <PlotView spec={fillSpec} height={360} outliner={false} properties={false} />}

      <Card className="flex flex-col gap-3 p-5">
        <h2 className="font-semibold text-ink">How the waves get there</h2>
        <p className="text-sm text-ink-muted">
          The parts upstream of the store don't slow the room themselves; they make, aim and keep the waves
          whose energy does. In order:
        </p>
        <ol className="flex flex-col gap-1.5 text-sm">
          {CHAIN.map((c, i) => (
            <li key={c.part} className="flex gap-2">
              <span className="w-5 shrink-0 text-right tabular-nums text-ink-muted">{i + 1}.</span>
              <span>
                <Link
                  to="/machine/$part"
                  params={{ part: c.part }}
                  className="font-medium text-accent hover:underline"
                >
                  {c.name}
                </Link>
                <span className="text-ink-muted">: {c.does}</span>
              </span>
            </li>
          ))}
        </ol>
      </Card>

      {profile && <ResearchPlot def={profile} height={420} about={false} />}
    </Page>
  );
}
