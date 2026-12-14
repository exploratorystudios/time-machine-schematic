// One investigation: the question, the answer, the numbers, how it was worked out, and a live plot of the
// relation it rests on where there is one.
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { Page } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { INVESTIGATIONS, investigationById } from "@/investigations/data";
import { VerdictBadge } from "@/investigations/ui";
import { useParts } from "@/machine/toolkit";
import { PlotView } from "@/plot";
import { Tex } from "@/symbols/tex";
import { tmUrl } from "@/tm/runtime";

export const Route = createFileRoute("/investigations/$id")({ component: InvestigationPage });

const STUDIES = "research-archive/temporal-field-tests/temporal-field-lab/studies";

function InvestigationPage() {
  const { id } = Route.useParams();
  const inv = investigationById.get(id);
  const { parts } = useParts();
  const spec = useMemo(() => inv?.plot?.(), [inv]);
  if (!inv)
    return (
      <Page title="Investigation not found">
        <Link to="/investigations" className="text-accent hover:underline">
          All investigations
        </Link>
      </Page>
    );
  const at = INVESTIGATIONS.indexOf(inv);
  const next = INVESTIGATIONS[at + 1];
  return (
    <Page
      title={inv.title}
      description={
        <span className="flex flex-wrap items-center gap-2 text-xs">
          <Link to="/investigations" className="text-accent hover:underline">
            Investigations
          </Link>
          <VerdictBadge verdict={inv.verdict} />
        </span>
      }
      actions={
        next && (
          <Link
            to="/investigations/$id"
            params={{ id: next.id }}
            className="rounded-md border border-line px-3 py-1.5 text-sm hover:border-accent/60"
          >
            {next.title} →
          </Link>
        )
      }
    >
      <Card className="flex flex-col gap-3 p-5" data-investigation-page={inv.id}>
        <p className="text-sm text-ink-muted">{inv.question}</p>
        <p className="text-base text-ink">{inv.answer}</p>
        {inv.tex && <Tex tex={inv.tex} block />}
      </Card>

      {spec && <PlotView spec={spec} height={380} outliner={false} properties={false} />}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card className="flex flex-col gap-2 p-5 text-sm">
          <h2 className="font-semibold text-ink">The numbers</h2>
          <dl className="flex flex-col gap-2">
            {inv.numbers.map(([k, v]) => (
              <div key={k}>
                <dt className="text-ink-muted">{k}</dt>
                <dd className="font-medium tabular-nums text-ink">{v}</dd>
              </div>
            ))}
          </dl>
        </Card>
        <Card className="flex flex-col gap-2 p-5 text-sm">
          <h2 className="font-semibold text-ink">How it was worked out</h2>
          <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-ink">
            {inv.how.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ol>
          {inv.scripts.length > 0 && (
            <p className="pt-1 text-ink-muted">
              Computed by{" "}
              {inv.scripts.map((s, i) => (
                <span key={s}>
                  {i > 0 && ", "}
                  <a
                    href={tmUrl(`${STUDIES}/${s}`)}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-xs text-accent hover:underline"
                  >
                    {s}
                  </a>
                </span>
              ))}{" "}
              (run with node). These are Claude's calculations, not part of Austin's model.
            </p>
          )}
          {inv.parts.length > 0 && (
            <p className="text-ink-muted">
              Bears on{" "}
              {inv.parts.map((p, i) => (
                <span key={p}>
                  {i > 0 && ", "}
                  <Link to="/machine/$part" params={{ part: p }} className="text-accent hover:underline">
                    {parts.find((q) => q.id === p)?.name ?? p}
                  </Link>
                </span>
              ))}
            </p>
          )}
          {inv.refs && inv.refs.length > 0 && (
            <ul className="flex flex-col gap-1 pt-1">
              {inv.refs.map((r) => (
                <li key={r.url}>
                  <a href={r.url} target="_blank" rel="noreferrer" className="text-accent hover:underline">
                    {r.label}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </Page>
  );
}
