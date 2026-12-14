import { createFileRoute, Link } from "@tanstack/react-router";
import { Page } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { formulas, groups, plotDefs, symbols, topics } from "@/research/registry";

export const Route = createFileRoute("/research/")({ component: TopicMap });

const PAGE = {
  "index.html": "explainer",
  "temporal-mechanics.html": "paper",
  "time_machine.html": "toolkit",
} as const;

function TopicMap() {
  return (
    <Page
      title="Temporal research"
      description={
        <>
          Austin's temporal-mechanics research in one tree: his explainer, his technical paper, his model code
          and his archive, organized by topic. Text is his, cut from his pages; every plot is computed by his
          own functions. {topics.length} topics · {formulas.length} formulas · {plotDefs.length} live plots ·{" "}
          {symbols.length} symbols.
        </>
      }
      actions={
        <div className="flex gap-3 text-sm">
          <Link to="/research/originals" className="text-accent hover:underline">
            Original pages
          </Link>
          <Link to="/research/archive" className="text-accent hover:underline">
            Research archive
          </Link>
        </div>
      }
    >
      {groups.map((g) => (
        <section key={g.id} className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-muted">{g.title}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {topics
              .filter((t) => t.group === g.id)
              .map((t) => (
                <Link key={t.id} to="/research/$topic" params={{ topic: t.id }} className="block">
                  <Card className="h-full p-4 transition-colors hover:bg-surface-raised" data-topic={t.id}>
                    <div className="text-sm font-semibold">{t.title}</div>
                    <div className="mt-2 flex flex-wrap gap-1 text-[0.7rem] text-ink-muted">
                      {t.sections.map((s) => (
                        <span
                          key={`${s.page}#${s.id}`}
                          className="rounded bg-surface-sunken px-1.5 py-0.5 font-mono"
                        >
                          {PAGE[s.page]}#{s.id}
                        </span>
                      ))}
                    </div>
                    <div className="mt-2 text-xs text-ink-muted">
                      {[
                        t.gifs.length && `${t.gifs.length} GIF${t.gifs.length > 1 ? "s" : ""}`,
                        t.plots.length && `${t.plots.length} plot${t.plots.length > 1 ? "s" : ""}`,
                        t.formulas.length &&
                          `${t.formulas.length} formula${t.formulas.length > 1 ? "s" : ""}`,
                        t.files.length && `${t.files.length} file${t.files.length > 1 ? "s" : ""}`,
                        t.archive.length && `${t.archive.length} archive`,
                        t.toolkit && `toolkit level ${t.toolkit.join(", ")}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  </Card>
                </Link>
              ))}
          </div>
        </section>
      ))}
    </Page>
  );
}
