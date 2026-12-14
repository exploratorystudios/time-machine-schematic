import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Download, FileText, Search } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useBackend } from "@/lib/backend";
import {
  type FetchState,
  fetchLibrary,
  fetchStatus,
  listPapers,
  type Paper,
  STATUS_LABEL,
} from "@/papers/api";

type Origin = "all" | "cited" | "austin";

/** The reference library: every work Austin cites plus his own documents. */
export function LibraryPanel() {
  const ready = useBackend((s) => s.status.state === "ready");
  const [papers, setPapers] = useState<Paper[]>([]);
  const [q, setQ] = useState("");
  const [origin, setOrigin] = useState<Origin>("all");
  const [topic, setTopic] = useState<string | null>(null);
  const [fetching, setFetching] = useState<FetchState | null>(null);

  const load = () => listPapers().then(setPapers);
  // biome-ignore lint/correctness/useExhaustiveDependencies: load once when the backend is up
  useEffect(() => {
    if (!ready) return;
    void load();
    fetchStatus().then((s) => s.running && void follow());
  }, [ready]);

  const follow = async (force = false) => {
    for await (const s of fetchLibrary({ force })) setFetching(s);
    await load();
  };

  const topics = useMemo(() => {
    const n = new Map<string, number>();
    for (const p of papers) for (const t of p.topics) n.set(t, (n.get(t) ?? 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14);
  }, [papers]);

  const shown = papers.filter((p) => {
    if (origin !== "all" && p.origin !== origin) return false;
    if (topic && !p.topics.includes(topic)) return false;
    const hay = `${p.title} ${p.authors.join(" ")} ${p.year ?? ""} ${p.venue ?? ""}`.toLowerCase();
    return !q || hay.includes(q.toLowerCase());
  });
  const counts: Record<string, number> = {};
  for (const p of papers) counts[p.status] = (counts[p.status] ?? 0) + 1;

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-semibold text-lg">Library</h2>
          <p className="text-sm text-ink-muted">
            Every work Austin cites, with where he cites it, plus his own guide, reports and pages.
          </p>
        </div>
        <Button variant="secondary" onClick={() => void follow()} disabled={!ready || fetching?.running}>
          <Download /> {fetching?.running ? "Fetching…" : "Fetch library"}
        </Button>
      </div>
      {fetching?.running && (
        <Callout title={`Fetching ${fetching.done} / ${fetching.total}`}>
          <Progress value={fetching.total ? fetching.done / fetching.total : 0} />
          <p className="mt-1 text-xs">{fetching.last?.title}</p>
        </Callout>
      )}
      <p className="text-xs text-ink-muted">
        {papers.filter((p) => p.origin === "cited").length} cited works ·{" "}
        {Object.entries(counts)
          .map(([k, v]) => `${v} ${STATUS_LABEL[k as Paper["status"]]?.label.toLowerCase() ?? k}`)
          .join(" · ")}
        . PDFs download only from the links in Austin's citations and stay in the app's data folder.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-64 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-ink-muted" />
          <Input
            className="pl-8"
            placeholder="Search title, author, year"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <SegmentedControl<Origin>
          aria-label="Source"
          value={origin}
          onValueChange={setOrigin}
          options={[
            { value: "all", label: "All" },
            { value: "cited", label: "Cited by Austin" },
            { value: "austin", label: "Austin's documents" },
          ]}
        />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {topics.map(([t, n]) => (
          <button
            type="button"
            key={t}
            onClick={() => setTopic(topic === t ? null : t)}
            className={`rounded-full border px-2.5 py-0.5 text-xs ${topic === t ? "border-accent bg-accent/10 text-accent" : "text-ink-muted hover:text-ink"}`}
          >
            {t} <span className="opacity-60">{n}</span>
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <EmptyState icon={<FileText />} title={papers.length ? "No matches" : "Library is empty"} />
      ) : (
        <ul className="flex flex-col divide-y rounded-surface border">
          {shown.map((p) => (
            <li key={p.id}>
              <Link
                to="/papers/$paperId"
                params={{ paperId: p.id }}
                className="flex items-start gap-3 px-4 py-3 hover:bg-surface-sunken"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate font-medium text-sm">{p.title}</span>
                  <span className="truncate text-xs text-ink-muted">
                    {[
                      p.authors.slice(0, 3).join(", ") + (p.authors.length > 3 ? " et al." : ""),
                      p.year,
                      p.venue,
                    ]
                      .filter(Boolean)
                      .join(" · ") || p.file}
                  </span>
                </div>
                {p.origin === "cited" && (
                  <span className="shrink-0 text-xs text-ink-muted">cited ×{p.cited_in.length}</span>
                )}
                <Badge tone={p.origin === "austin" ? "good" : STATUS_LABEL[p.status].tone}>
                  {p.origin === "austin" ? "Austin" : STATUS_LABEL[p.status].label}
                </Badge>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
