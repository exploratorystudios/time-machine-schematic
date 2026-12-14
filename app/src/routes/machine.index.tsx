// The Machine: the Time Stasis Chamber, every part in the order it is built, with what each part does for
// the passenger's clock and how solid its physics is. Parts come from the toolkit (lab/toolkit.js).
import { createFileRoute, Link } from "@tanstack/react-router";
import { Page } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { STATUS } from "@/machine/parts";
import { useParts } from "@/machine/toolkit";
import { PartCard, StatusBadge } from "@/machine/ui";

export const Route = createFileRoute("/machine/")({ component: MachinePage });

function MachinePage() {
  const { groups, error } = useParts();
  return (
    <Page
      title="The Machine"
      description="The Time Stasis Chamber, part by part, in the order it is built. Every part has a live 3D view with its fields, what it does for the passenger's clock, and how solid its physics is."
    >
      <Card className="grid gap-4 p-5 sm:grid-cols-4" data-machine-summary>
        <Stat big="0.0086 s/s" small="the passenger's clock" />
        <Stat big="31 s" small="inside, per hour outside" />
        <Stat big="0.24 Suns" small="2.1 km across" />
        <Stat big="Option A" small="accepted design (2026-12-11)" />
        <p className="text-sm text-ink-muted sm:col-span-4">
          How it slows a clock: base chambers breathe and launch temporal waves; Hyper Time Cubes add them up
          into emitters; lasers aim them; crystals and reflectors store them. Stored energy digs the temporal
          well (Rule 3), and a calm room in the middle of that energy runs slow with no force and no tide
          (Birkhoff).{" "}
          <Link to="/machine/ledger" className="text-accent hover:underline">
            The clock ledger
          </Link>{" "}
          shows how each part adds up to 0.0086.
        </p>
      </Card>

      <Card className="flex flex-col gap-2 p-5 text-sm">
        <h2 className="font-semibold text-ink">What is proven and what is assumed</h2>
        <ul className="flex flex-col gap-1.5">
          {(["exact", "engineering", "assumed"] as const).map((s) => (
            <li key={s} className="flex flex-wrap items-baseline gap-2">
              <StatusBadge status={s} />
              <span className="text-ink-muted">{STATUS[s].meaning}</span>
            </li>
          ))}
        </ul>
        <p className="text-ink-muted">
          One assumption carries every wave-based part: temporal charge. Everything else, the slowdown from
          stored energy, the calm room, the stress limits and the wall masses, is exact general relativity,
          and would work the same with light as the stored energy. The scalar–tensor route to temporal charge
          was tested and ruled out (see{" "}
          <Link
            to="/investigations/$id"
            params={{ id: "temporal-charge" }}
            className="text-accent hover:underline"
          >
            Investigations
          </Link>
          ).
        </p>
      </Card>

      {error && <p className="text-sm text-bad">{error}</p>}
      {groups.map((g, i) => (
        <section key={g.title} className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-muted">
            {i + 1} · {g.title}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {g.items.map((p) => (
              <PartCard key={p.id} part={p} />
            ))}
          </div>
        </section>
      ))}

      <p className="text-sm text-ink-muted">
        How we got here, design by design:{" "}
        <Link to="/history" className="text-accent hover:underline">
          Design history
        </Link>
        . Questions we asked of it (nesting chambers, Time Holes, spinning shells, time loops):{" "}
        <Link to="/investigations" className="text-accent hover:underline">
          Investigations
        </Link>
        .
      </p>
    </Page>
  );
}

function Stat({ big, small }: { big: string; small: string }) {
  return (
    <div className="flex flex-col">
      <span className="text-2xl font-semibold tabular-nums text-ink">{big}</span>
      <span className="text-xs text-ink-muted">{small}</span>
    </div>
  );
}
