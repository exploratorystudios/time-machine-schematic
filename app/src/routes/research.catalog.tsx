import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { Page } from "@/components/app-shell";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { type CatalogHits, searchCatalog } from "@/research/catalog";
import { groups, topicById, topics } from "@/research/registry";
import { type CatalogTab, FormulaEntry, FunctionCard, MethodCard } from "@/research/ui/catalog-cards";
import { useCatalog } from "@/research/ui/catalog-data";
import { SourceLink } from "@/research/ui/source-link";
import { visuals } from "@/research/visuals";

interface CatalogSearch {
  tab?: CatalogTab;
  /** Substring search over names, titles, files, symbol ids, comments and linked ids. */
  q?: string;
  /** Only entries of this topic id. */
  topic?: string;
}

const TABS: CatalogTab[] = ["formulas", "functions", "methods"];
const LABEL: Record<CatalogTab, string> = {
  formulas: "Formulas",
  functions: "Functions",
  methods: "Methods",
};

export const Route = createFileRoute("/research/catalog")({
  component: CatalogPage,
  validateSearch: (s: Record<string, unknown>): CatalogSearch => ({
    ...(TABS.includes(s.tab as CatalogTab) ? { tab: s.tab as CatalogTab } : {}),
    ...(typeof s.q === "string" && s.q ? { q: s.q } : typeof s.q === "number" ? { q: String(s.q) } : {}),
    ...(typeof s.topic === "string" && s.topic ? { topic: s.topic } : {}),
  }),
});

const heading = "text-sm font-semibold uppercase tracking-wider text-ink-muted";

function CatalogPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { catalog, error } = useCatalog();
  const q = search.q ?? "";
  const topic = search.topic && topicById.has(search.topic) ? search.topic : undefined;

  const hits: CatalogHits | undefined = useMemo(
    () => catalog && searchCatalog(catalog, q, { topics, visuals }, topic),
    [catalog, q, topic],
  );
  const names = useMemo(() => new Map((catalog?.functions ?? []).map((f) => [f.id, f.name])), [catalog]);
  // With no tab in the link, open the first one that has something to show.
  const tab = search.tab ?? TABS.find((t) => hits?.[t].length) ?? "formulas";
  const set = (next: Partial<CatalogSearch>) =>
    navigate({ search: (prev) => ({ ...prev, ...next }), replace: true });

  return (
    <Page
      title="Formulas, functions and methods"
      description={
        <>
          One catalog of Austin's formulas, the functions of his model the app calls, and how each live plot
          is computed. Signatures, comments and return statements are quoted from his files; lines marked
          "note" are written for the app.
          {catalog && (
            <>
              {" "}
              {catalog.counts.formulas} formulas · {catalog.counts.functions} functions ·{" "}
              {catalog.counts.methods} methods · {catalog.counts.crossLinks} cross-links.
            </>
          )}
        </>
      }
      actions={
        <Link to="/research" className="text-sm text-accent hover:underline">
          Topic map
        </Link>
      }
    >
      <div className="flex flex-wrap items-center gap-3">
        <SegmentedControl
          aria-label="Catalog section"
          value={tab}
          onValueChange={(t) => set({ tab: t })}
          options={TABS.map((t) => ({ value: t, label: `${LABEL[t]}${hits ? ` ${hits[t].length}` : ""}` }))}
        />
        <Input
          type="search"
          aria-label="Search the catalog"
          placeholder="Search names, files, symbols, comments…"
          value={q}
          onChange={(e) => set({ q: e.target.value || undefined })}
          className="min-w-56 max-w-md flex-1"
        />
        {topic && (
          <span className="flex items-center gap-2 rounded bg-surface-sunken px-2 py-1 text-xs">
            Topic:{" "}
            <Link to="/research/$topic" params={{ topic }} className="text-accent hover:underline">
              {topicById.get(topic)?.title}
            </Link>
            <button
              type="button"
              className="text-ink-muted hover:text-ink"
              onClick={() => set({ topic: undefined })}
            >
              clear
            </button>
          </span>
        )}
      </div>

      {error && <p className="text-sm text-bad">Could not read his files: {error}</p>}
      {!catalog && !error && <p className="text-sm text-ink-muted">Reading his files…</p>}
      {hits && hits[tab].length === 0 && (
        <p className="text-sm text-ink-muted">Nothing matches in {LABEL[tab]}.</p>
      )}

      {hits && tab === "formulas" && <Formulas hits={hits} names={names} />}
      {hits && tab === "functions" && <Functions hits={hits} />}
      {hits && tab === "methods" && (
        <div className="space-y-3">
          {hits.methods.map((m) => (
            <MethodCard key={m.plot} method={m} names={names} />
          ))}
        </div>
      )}

      {catalog && tab === "functions" && catalog.unresolved.length > 0 && !q && !topic && (
        <section className="space-y-1">
          <h2 className={heading}>Calls not located in his JavaScript</h2>
          <ul className="space-y-1 text-xs">
            {catalog.unresolved.map((u) => (
              <li key={`${u.plot}:${u.key}`}>
                <code className="font-mono">{u.call}</code>{" "}
                <span className="text-ink-muted">
                  (plot {u.plot}) note: {u.note}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Page>
  );
}

/** By topic, in the topic map's order; a formula that several topics list appears under each. */
function Formulas({ hits, names }: { hits: CatalogHits; names: Map<string, string> }) {
  const loose = hits.formulas.filter((f) => f.topics.length === 0);
  return (
    <div className="space-y-8">
      {groups.map((g) => {
        const inGroup = topics
          .filter((t) => t.group === g.id)
          .map((t) => ({ t, fs: hits.formulas.filter((f) => f.topics.includes(t.id)) }))
          .filter((x) => x.fs.length);
        if (!inGroup.length) return null;
        return (
          <section key={g.id} className="space-y-4">
            <h2 className={heading}>{g.title}</h2>
            {inGroup.map(({ t, fs }) => (
              <div key={t.id} className="space-y-3">
                <Link
                  to="/research/$topic"
                  params={{ topic: t.id }}
                  className="text-sm font-semibold text-accent hover:underline"
                >
                  {t.title}
                </Link>
                {fs.map((f) => (
                  <FormulaEntry key={f.formula.id} entry={f} names={names} />
                ))}
              </div>
            ))}
          </section>
        );
      })}
      {loose.length > 0 && (
        <section className="space-y-3">
          <h2 className={heading}>Not listed by a topic</h2>
          {loose.map((f) => (
            <FormulaEntry key={f.formula.id} entry={f} names={names} />
          ))}
        </section>
      )}
    </div>
  );
}

/** By file of his, in file order. */
function Functions({ hits }: { hits: CatalogHits }) {
  const files = [...new Set(hits.functions.map((f) => f.file))];
  return (
    <div className="space-y-8">
      {files.map((file) => (
        <section key={file} className="space-y-3">
          <h2 className="flex items-baseline gap-2">
            <SourceLink source={{ file }} className="text-sm font-semibold" />
            <span className="text-xs text-ink-muted">
              {hits.functions.filter((f) => f.file === file).length} called
            </span>
          </h2>
          {hits.functions
            .filter((f) => f.file === file)
            .map((f) => (
              <FunctionCard key={f.id} fn={f} />
            ))}
        </section>
      ))}
    </div>
  );
}
