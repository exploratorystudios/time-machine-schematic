import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Page } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { PlotDeck } from "@/plot";
import type { PlotSpec } from "@/plot/contract";
import { ARCHIVE_FILES, jsonToPlots, parseCsv, tableToPlots } from "@/research/archive/data";
import { plotDefById } from "@/research/plots";
import { topics } from "@/research/registry";
import { Markdown } from "@/research/ui/markdown";
import { ResearchPlot } from "@/research/ui/research-plot";
import { visuals } from "@/research/visuals";
import { tmUrl } from "@/tm/runtime";

export const Route = createFileRoute("/research/archive")({
  component: Archive,
  validateSearch: (s: Record<string, unknown>): { file?: string } =>
    typeof s.file === "string" && ARCHIVE_FILES.includes(s.file) ? { file: s.file } : {},
});

const REPORTS = [
  "research-archive/temporal-field-tests/temporal-field-lab/temporal-report-2026-12-12.md",
  "research-archive/temporal-field-tests/temporal-field-lab/studies/ground-truth.md",
  "research-archive/temporal-field-tests/temporal-field-lab/studies/time-chamber-coupling.md",
  "research-archive/temporal-field-tests/temporal-field-lab/temporal-mechanics-report.md",
  "research-archive/temporal-field-tests/temporal-field-lab/temporal-report.md",
  "research-archive/temporal-field-tests/temporal-field-lab/GOAL.md",
  "research-archive/temporal-field-tests/temporal_mechanics_guide.pdf",
  "research-archive/rotating_chambers_research_archive/rotating_chambers_temporal_fields_report.html",
  "research-archive/rotating_chambers_research_archive/README.txt",
  "research-archive/README.md",
];
const REPORT_NOTE: Record<string, string> = {
  [REPORTS[0] as string]: "current source of truth (12 Dec)",
};

const ext = (f: string) => f.slice(f.lastIndexOf(".") + 1).toLowerCase();
const short = (f: string) => f.replace("research-archive/", "");

/** Folder → files, one level of grouping under research-archive/. */
function folders() {
  const m = new Map<string, string[]>();
  for (const f of ARCHIVE_FILES) {
    const parts = short(f).split("/");
    const key = parts.length > 2 ? parts.slice(0, -1).join("/") : (parts[0] ?? "");
    m.set(key, [...(m.get(key) ?? []), f]);
  }
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b));
}

function Archive() {
  const { file } = Route.useSearch();
  const [q, setQ] = useState("");
  const groups = useMemo(folders, []);
  const selected = file ?? REPORTS[0] ?? "";
  const shown = groups
    .map(([k, fs]) => [k, fs.filter((f) => f.toLowerCase().includes(q.toLowerCase()))] as const)
    .filter(([, fs]) => fs.length);

  return (
    <div className="flex h-full min-h-0">
      <aside className="w-72 shrink-0 overflow-y-auto border-r border-line px-3 py-4 text-xs">
        <Link to="/research" className="text-accent hover:underline">
          ← Temporal research
        </Link>
        <h2 className="mt-3 mb-1 font-semibold uppercase tracking-wider text-ink-muted">Reports</h2>
        <ul className="space-y-0.5">
          {REPORTS.map((f) => (
            <FileItem
              key={f}
              f={f}
              selected={selected}
              label={short(f).split("/").pop() ?? f}
              note={REPORT_NOTE[f]}
            />
          ))}
        </ul>
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={`Filter ${ARCHIVE_FILES.length} files`}
          className="my-3 h-8 text-xs"
        />
        {shown.map(([k, fs]) => (
          <details key={k} open={!!q || fs.includes(selected)} className="mb-1">
            <summary className="cursor-pointer py-0.5 font-medium text-ink">
              {k} <span className="text-ink-muted">({fs.length})</span>
            </summary>
            <ul className="ml-2 space-y-0.5 border-l border-line pl-2">
              {fs.map((f) => (
                <FileItem key={f} f={f} selected={selected} label={f.split("/").pop() ?? f} />
              ))}
            </ul>
          </details>
        ))}
      </aside>
      <div className="min-w-0 flex-1 overflow-y-auto">
        <Page title={selected.split("/").pop() ?? "Archive"} description={<FileMeta f={selected} />}>
          <Viewer key={selected} f={selected} />
        </Page>
      </div>
    </div>
  );
}

function FileItem({
  f,
  selected,
  label,
  note,
}: {
  f: string;
  selected: string;
  label: string;
  note?: string;
}) {
  return (
    <li>
      <Link
        to="/research/archive"
        search={{ file: f }}
        className={`block truncate rounded px-1 py-0.5 hover:bg-surface-raised ${f === selected ? "bg-surface-sunken font-semibold text-accent" : "text-ink"}`}
        title={short(f)}
      >
        {label}
        {note && <span className="ml-1 font-normal text-ink-muted">· {note}</span>}
      </Link>
    </li>
  );
}

function FileMeta({ f }: { f: string }) {
  const linked = topics.filter((t) => t.archive.includes(f));
  return (
    <span className="text-xs">
      <a href={tmUrl(f)} target="_blank" rel="noreferrer" className="font-mono text-accent hover:underline">
        {f}
      </a>
      {linked.length > 0 && (
        <>
          {" "}
          · topics:{" "}
          {linked.map((t, i) => (
            <span key={t.id}>
              {i > 0 && ", "}
              <Link to="/research/$topic" params={{ topic: t.id }} className="text-accent hover:underline">
                {t.title}
              </Link>
            </span>
          ))}
        </>
      )}
    </span>
  );
}

const TEXT_LIMIT = 300_000;

function Viewer({ f }: { f: string }) {
  const e = ext(f);
  const framed = e === "html" || e === "pdf";
  const binary = e === "blend";
  const [text, setText] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (framed || binary) return;
    fetch(tmUrl(f))
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(`${r.status}`))))
      .then(setText, (x: Error) => setErr(x.message));
  }, [f, framed, binary]);

  // Live plots of the demos in this file of his (archive viewers), in the order they sit in it.
  const live = useMemo(() => {
    const ids = visuals
      .filter((v) => v.where.split(":")[0] === f && v.plots.length)
      .sort((a, b) => Number(a.where.split(":")[1] ?? 0) - Number(b.where.split(":")[1] ?? 0))
      .flatMap((v) => v.plots);
    return [...new Set(ids)].map((id) => plotDefById.get(id)).filter((d) => !!d);
  }, [f]);
  const plots = useMemo<PlotSpec[]>(() => {
    if (text == null) return [];
    try {
      if (e === "csv") {
        const t = parseCsv(text);
        return t ? tableToPlots(f, short(f), t) : [];
      }
      if (e === "json") return jsonToPlots(f, short(f), JSON.parse(text));
      // His data scripts: `const name = {...};` around plain JSON.
      const m =
        e === "js" && text.length < 4_000_000
          ? text.match(/^\s*(?:\/\/[^\n]*\n)*\s*const\s+\w+\s*=\s*([[{][\s\S]*[\]}])\s*;?\s*$/)
          : null;
      if (m?.[1]) return jsonToPlots(f, short(f), JSON.parse(m[1]));
    } catch {
      return [];
    }
    return [];
  }, [text, e, f]);

  if (framed)
    return (
      <iframe
        title={f}
        src={tmUrl(f)}
        className="h-[calc(100vh-11rem)] w-full rounded-lg border border-line bg-white"
      />
    );
  if (binary)
    return (
      <a href={tmUrl(f)} download className="text-sm text-accent hover:underline">
        Download {f.split("/").pop()} (Blender file)
      </a>
    );
  if (err) return <p className="text-sm text-bad">Could not load: {err}</p>;
  if (text == null)
    return (
      <div className="flex h-40 items-center justify-center">
        <Spinner />
      </div>
    );
  if (e === "md")
    return (
      <Card className="p-6">
        <Markdown text={text} path={f} />
      </Card>
    );
  return (
    <>
      {live.length > 0 && (
        <PlotDeck
          id={`archive-live-${f}`}
          plots={live.map((d) => ({ id: d.id, title: d.title }))}
          height={420}
          render={(item, { height }) => {
            const def = plotDefById.get(item.id);
            return def ? <ResearchPlot def={def} height={height} /> : null;
          }}
        />
      )}
      {plots.length > 0 && (
        <div className="space-y-1">
          <div className="px-1 text-xs text-ink-muted">His results file, plotted as stored</div>
          <PlotDeck id={`archive-file-${f}`} plots={plots} height={340} />
        </div>
      )}
      <Card className="p-0">
        <pre className="max-h-[70vh] overflow-auto p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words">
          {text.length > TEXT_LIMIT
            ? `${text.slice(0, TEXT_LIMIT)}\n\n… (${text.length - TEXT_LIMIT} more characters; open the file for all of it)`
            : text}
        </pre>
      </Card>
    </>
  );
}
