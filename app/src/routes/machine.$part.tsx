// One part of the machine: its live view (with every field layer the part has), what it is and how it
// works (the toolkit's own text and numbers), what it does for the passenger's clock, how solid its physics
// is, what it is made of and used in, and its other plots.

import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Page } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { PART_EXTRA, type PartPlot, STATUS } from "@/machine/parts";
import { useParts } from "@/machine/toolkit";
import { clockSentence, StatusBadge } from "@/machine/ui";
import { isFollower } from "@/research/engineering";
import { plotDefById } from "@/research/plots";
import { topicById } from "@/research/registry";
import { ResearchPlot, withParams } from "@/research/ui/research-plot";
import { loadResearch, research } from "@/tm/runtime";

export const Route = createFileRoute("/machine/$part")({ component: PartPage });

const describe = (p: PartPlot) => {
  const def = plotDefById.get(p.id);
  if (!def) return p.id;
  const picked = Object.entries(p.params ?? {})
    .map(([k, v]) => def.params?.find((q) => q.id === k)?.options?.find((o) => o.value === v)?.label)
    .filter((x) => x && !/^(Whole chamber|Core Magnet|Orbit Magnets|Mass Spheres)$/.test(x));
  return picked.length ? `${def.title} · ${picked.join(" · ")}` : def.title;
};

function PartPage() {
  const { part: id } = Route.useParams();
  const { parts, error } = useParts();
  const part = parts.find((p) => p.id === id);
  const x = PART_EXTRA[id];
  const index = parts.findIndex((p) => p.id === id);
  const prev = parts[index - 1];
  const next = parts[index + 1];
  const usedIn = parts.filter((p) => p.madeOf.includes(id));
  const scene = useMemo(() => {
    const def = x && plotDefById.get(x.scene.id);
    return def ? withParams(def, x.scene.params) : undefined;
  }, [x]);
  // which of the part's other plots is shown; back to the first on another part
  const [picked, setPicked] = useState<{ part: string; i: number }>({ part: id, i: 0 });
  const more = picked.part === id ? picked.i : 0;
  const setMore = (i: number) => setPicked({ part: id, i });
  // the scene is already at the top, with its own Style and Layer controls
  // A figure is offered once, by its first view; its other views switch inside the workspace.
  const other =
    x?.plots.filter((p) => plotDefById.has(p.id) && p.id !== x.scene.id && !isFollower(p.id)) ?? [];
  const shown = other[more];
  const moreDef = useMemo(() => {
    const def = shown && plotDefById.get(shown.id);
    return def ? withParams(def, shown.params) : undefined;
  }, [shown]);
  const alone = useAlone(x?.alone);

  if (!part)
    return (
      <Page title={error ? "The parts list did not load" : "Loading the part…"}>
        {error && <p className="text-sm text-bad">{error}</p>}
        <Link to="/machine" className="text-accent hover:underline">
          Back to the Machine
        </Link>
      </Page>
    );

  return (
    <Page
      wide
      title={part.name}
      description={
        <span className="flex flex-wrap items-center gap-2 text-xs">
          <Link to="/machine" className="text-accent hover:underline">
            The Machine
          </Link>
          <span className="text-ink-muted">
            / {part.group} · part {part.step} of {parts.length}
          </span>
          {x && <StatusBadge status={x.status} />}
        </span>
      }
      actions={
        <div className="flex gap-2">
          {prev && (
            <Link
              to="/machine/$part"
              params={{ part: prev.id }}
              className="rounded-md border border-line px-3 py-1.5 text-sm hover:border-accent/60"
            >
              ← {prev.name}
            </Link>
          )}
          {next && (
            <Link
              to="/machine/$part"
              params={{ part: next.id }}
              className="rounded-md border border-accent/60 bg-accent/10 px-3 py-1.5 text-sm hover:bg-accent/20"
            >
              {next.name} →
            </Link>
          )}
        </div>
      }
    >
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]" data-part-page={id}>
        <div className="flex min-w-0 flex-col gap-4">
          {scene ? (
            <ResearchPlot
              key={`${id}-scene`}
              def={scene}
              height={560}
              title={`${part.name}: ${part.see ? "the live view" : scene.title}`}
            />
          ) : (
            <Card className="p-6 text-sm text-ink-muted">No plot shows this part yet.</Card>
          )}
          {part.see && <p className="text-sm text-ink-muted">{part.see}</p>}
        </div>

        <aside className="flex flex-col gap-4 text-sm">
          <Card className="flex flex-col gap-2 p-4">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">What it is</h2>
            <p className="text-ink">{part.what}</p>
            <h2 className="pt-1 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              How it works
            </h2>
            <p className="text-ink">{part.how}</p>
            {part.numbers.length > 0 && (
              <dl className="mt-1 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1">
                {part.numbers.map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-ink-muted">{k}</dt>
                    <dd className="text-right font-medium tabular-nums text-ink">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
          </Card>

          {x && (
            <Card className="flex flex-col gap-2 p-4">
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                What it does for the clock
              </h2>
              <p className="text-ink">{x.clock}</p>
              {alone !== null && (
                <p className="text-ink-muted">
                  On its own (held by its machinery, nothing else present) it would slow the room to{" "}
                  <span className="font-medium tabular-nums text-ink">{alone.toPrecision(3)} s/s</span>:{" "}
                  {clockSentence(alone)}. From the exact solve (calmChamberData.alone).
                </p>
              )}
              <Link to="/machine/ledger" className="text-accent hover:underline">
                The whole clock ledger
              </Link>
            </Card>
          )}

          {x && (
            <Card className="flex flex-col gap-2 p-4">
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                How solid it is
              </h2>
              <StatusBadge status={x.status} className="self-start" />
              <p className="text-ink">{x.statusNote}</p>
              <p className="text-xs text-ink-muted">{STATUS[x.status].meaning}</p>
            </Card>
          )}

          {(part.madeOf.length > 0 || usedIn.length > 0) && (
            <Card className="flex flex-col gap-1.5 p-4">
              {part.madeOf.length > 0 && (
                <p>
                  <span className="text-ink-muted">Made of </span>
                  {part.madeOf.map((m, i) => (
                    <span key={m}>
                      {i > 0 && ", "}
                      <Link to="/machine/$part" params={{ part: m }} className="text-accent hover:underline">
                        {parts.find((p) => p.id === m)?.name ?? m}
                      </Link>
                    </span>
                  ))}
                </p>
              )}
              {usedIn.length > 0 && (
                <p>
                  <span className="text-ink-muted">Used in </span>
                  {usedIn.map((u, i) => (
                    <span key={u.id}>
                      {i > 0 && ", "}
                      <Link
                        to="/machine/$part"
                        params={{ part: u.id }}
                        className="text-accent hover:underline"
                      >
                        {u.name}
                      </Link>
                    </span>
                  ))}
                </p>
              )}
            </Card>
          )}

          {x && x.topics.length > 0 && (
            <Card className="flex flex-col gap-1 p-4">
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Written up in
              </h2>
              {x.topics.map((t) => {
                const topic = topicById.get(t);
                return topic ? (
                  <Link
                    key={t}
                    to="/research/$topic"
                    params={{ topic: t }}
                    className="text-accent hover:underline"
                  >
                    {topic.title}
                  </Link>
                ) : null;
              })}
            </Card>
          )}
        </aside>
      </div>

      {other.length > 0 && (
        <section className="flex flex-col gap-3" data-more-views>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-muted">
            More views of the {part.name} · {other.length}
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {other.map((p, i) => (
              <button
                type="button"
                key={`${p.id}-${JSON.stringify(p.params ?? {})}`}
                onClick={() => setMore(i)}
                className={cn(
                  "rounded-md border px-2.5 py-1 text-left text-xs",
                  i === more
                    ? "border-accent bg-accent/15 text-ink"
                    : "border-line text-ink-muted hover:text-ink",
                )}
              >
                {describe(p)}
              </button>
            ))}
          </div>
          {moreDef && <ResearchPlot key={`${id}-more-${more}`} def={moreDef} height={480} />}
        </section>
      )}
    </Page>
  );
}

/** A part's own effect on the room clock, from the exact solve's "alone" profiles. */
function useAlone(key: string | undefined): number | null {
  const [v, setV] = useState<number | null>(null);
  useEffect(() => {
    setV(null);
    if (!key) return;
    let live = true;
    loadResearch().then(() => {
      const d = research<{ alone: Record<string, number[]> }>("calmChamberData");
      const r = d.alone[key]?.[0];
      if (live && typeof r === "number") setV(r);
    });
    return () => {
      live = false;
    };
  }, [key]);
  return v;
}
