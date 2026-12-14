import { createFileRoute, Link } from "@tanstack/react-router";
import { Page } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { PlotDeck } from "@/plot";
import { plotDefById } from "@/research/plots";
import { formulaById, groups, symbolColors, symbols, topicById } from "@/research/registry";
import { FormulaCard } from "@/research/ui/formula-card";
import { ResearchPlot } from "@/research/ui/research-plot";
import { SectionView } from "@/research/ui/section-view";
import { SourceLink } from "@/research/ui/source-link";
import { visualByGif } from "@/research/visuals";
import { SymbolKey } from "@/symbols";
import { tmPage, tmUrl } from "@/tm/runtime";

export const Route = createFileRoute("/research/$topic")({ component: TopicPage });

function TopicPage() {
  const { topic: id } = Route.useParams();
  const t = topicById.get(id);
  if (!t)
    return (
      <Page title="Topic not found">
        <Link to="/research" className="text-accent hover:underline">
          Back to the topic map
        </Link>
      </Page>
    );
  const story = t.sections.filter((s) => s.page !== "temporal-mechanics.html");
  const paper = t.sections.filter((s) => s.page === "temporal-mechanics.html");
  const fs = t.formulas.map((f) => formulaById.get(f)).filter((f) => !!f);
  const defs = t.plots.map((p) => plotDefById.get(p)).filter((d) => !!d);
  const used = new Set([
    ...fs.flatMap((f) => f.symbols),
    ...defs.flatMap((d) => [d.axes.x.sym, d.axes.y.sym, ...(d.params ?? []).map((p) => p.sym)]),
  ]);
  // One deck for the page: the plots of his GIFs in the order his page shows them, then the rest.
  const gifOf = new Map<string, string>();
  for (const g of t.gifs) for (const p of visualByGif.get(g)?.plots ?? []) if (!gifOf.has(p)) gifOf.set(p, g);
  const ordered = [
    ...[...gifOf.keys()].map((p) => plotDefById.get(p)).filter((d) => !!d),
    ...defs.filter((d) => !gifOf.has(d.id)),
  ];
  const key = symbols.filter((s) => used.has(s.id));
  const group = groups.find((g) => g.id === t.group);

  return (
    <Page
      title={t.title}
      description={
        <span className="text-xs">
          <Link to="/research" className="text-accent hover:underline">
            Temporal research
          </Link>{" "}
          / {group?.title}
          {t.toolkit && (
            <>
              {" "}
              ·{" "}
              <a
                href={tmPage("time_machine.html")}
                target="_blank"
                rel="noreferrer"
                className="text-accent hover:underline"
              >
                live in his toolkit, level {t.toolkit.join(", ")}
              </a>
            </>
          )}
        </span>
      }
    >
      {story.length > 0 && (
        <Card className="space-y-8 p-6">
          {story.map((s) => (
            <SectionView key={s.id} refs={s} />
          ))}
        </Card>
      )}

      {ordered.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-muted">
            Live models · {ordered.length}
          </h2>
          <PlotDeck
            id={`topic-${t.id}`}
            plots={ordered.map((d) => ({ id: d.id, title: d.title }))}
            height={460}
            count={1}
            render={(item, { height }) => {
              const def = plotDefById.get(item.id);
              const gif = gifOf.get(item.id);
              return def ? (
                <div className="space-y-2">
                  <ResearchPlot def={def} height={height} />
                  {gif && <OriginalAnimation gif={gif} />}
                </div>
              ) : null;
            }}
          />
        </section>
      )}

      {(paper.length > 0 || fs.length > 0) && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-muted">The math</h2>
          <Link
            to="/research/catalog"
            search={{ topic: t.id }}
            className="text-xs text-accent hover:underline"
          >
            Formulas, functions and methods
          </Link>
          {paper.length > 0 && (
            <Card className="space-y-6 p-6">
              {paper.map((s) => (
                <SectionView key={s.id} refs={s} />
              ))}
            </Card>
          )}
          {fs.length > 0 && (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
              <div className="space-y-3">
                {fs.map((f) => (
                  <FormulaCard key={f.id} formula={f} />
                ))}
              </div>
              {key.length > 0 && (
                <Card className="h-fit p-3 lg:sticky lg:top-4">
                  <div className="mb-1 text-xs font-semibold text-ink-muted">Symbol key</div>
                  <SymbolKey symbols={key} colors={symbolColors} compact />
                </Card>
              )}
            </div>
          )}
        </section>
      )}

      <section className="grid gap-4 md:grid-cols-2">
        <Card className="p-4 text-sm">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">Sources</h2>
          <ul className="space-y-1">
            {t.sections.map((s) => (
              <li key={`${s.page}#${s.id}`}>
                <a
                  href={tmPage(s.page, s.page === "index.html" ? s.id : s.id.split(".")[0])}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-xs text-accent hover:underline"
                >
                  {s.page}#{s.id}
                </a>
              </li>
            ))}
            {t.gifs.map((g) => (
              <li key={g}>
                <SourceLink source={{ file: `assets/${g}` }} />
              </li>
            ))}
            {t.files.map((f) => (
              <li key={`${f.file}:${f.lines}`}>
                <SourceLink source={f} />
              </li>
            ))}
          </ul>
          {t.archive.length > 0 && (
            <>
              <h3 className="mt-3 mb-1 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                In the archive
              </h3>
              <ul className="space-y-1">
                {t.archive.map((a) => (
                  <li key={a}>
                    <Link
                      to="/research/archive"
                      search={{ file: a }}
                      className="font-mono text-xs text-accent hover:underline"
                    >
                      {a.replace("research-archive/", "")}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
        <Card className="p-4 text-sm">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Related topics
          </h2>
          <ul className="space-y-1">
            {t.related.map((r) => (
              <li key={r}>
                <Link to="/research/$topic" params={{ topic: r }} className="text-accent hover:underline">
                  {topicById.get(r)?.title}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </section>
    </Page>
  );
}

/** His GIF for the selected plot, folded away under it (with his alt text), never removed. */
function OriginalAnimation({ gif }: { gif: string }) {
  const v = visualByGif.get(gif);
  return (
    <details className="rounded-lg border border-line px-3 py-2 text-xs">
      <summary className="cursor-pointer text-ink-muted">Original animation · {v?.title ?? gif}</summary>
      <img
        src={tmUrl(`assets/${gif}`)}
        alt={v?.shows ?? gif}
        loading="lazy"
        className="mt-2 w-full rounded-md"
      />
      <p className="mt-1 text-ink-muted">
        <a href={tmUrl(`assets/${gif}`)} download className="text-accent hover:underline">
          Download GIF
        </a>
        {v?.differences?.length ? ` · ${v.differences.length} differences from the live plot recorded` : null}
      </p>
    </details>
  );
}
