import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Page } from "@/components/app-shell";
import { Download, FileCode, Gauge, ImageIcon, Search, Star, Trash2 } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { formatBytes } from "@/lib/utils";
import {
  deleteExport,
  deletePlot,
  downloadBlob,
  type PlotExport,
  type SavedPlot,
  usePlotExports,
  useSavedPlots,
} from "@/plot";
import { ProvenanceBadge } from "@/plot/panels";
import { savedKey } from "@/plot/workspace/library";
import { plotDefById } from "@/research/plots";

type Tab = "saved" | "exports";

export const Route = createFileRoute("/gallery")({
  validateSearch: (raw: Record<string, unknown>): { tab?: Tab } => ({
    tab: raw.tab === "exports" ? "exports" : undefined,
  }),
  component: Gallery,
});

function useBlobUrl(blob: Blob | undefined) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) return setUrl(undefined);
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}

const matches = (q: string, ...parts: (string | undefined)[]) => {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const text = parts.filter(Boolean).join(" ").toLowerCase();
  return words.every((w) => text.includes(w));
};

/** Delete asks once more, in place, before anything is removed. */
function DeleteButton({ label, onDelete }: { label: string; onDelete: () => void }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const id = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(id);
  }, [armed]);
  return armed ? (
    <Button size="sm" variant="danger" onClick={onDelete} aria-label={`Confirm delete ${label}`}>
      <Trash2 /> Delete?
    </Button>
  ) : (
    <Button
      size="sm"
      variant="ghost"
      onClick={() => setArmed(true)}
      aria-label={`Delete ${label}`}
      title="Delete"
    >
      <Trash2 />
    </Button>
  );
}

function Tile({
  picture,
  title,
  meta,
  actions,
  to,
}: {
  picture: React.ReactNode;
  title: string;
  meta: React.ReactNode;
  actions: React.ReactNode;
  to?: { id: string };
}) {
  const frame =
    "grid aspect-[16/10] w-full place-items-center overflow-hidden border-b border-line bg-surface text-ink-muted/50 [&_svg]:size-8";
  return (
    <li className="flex flex-col overflow-hidden rounded-card border border-line bg-surface-raised">
      {to ? (
        <Link to="/plot" search={to} className={frame} aria-label={`Open ${title} in the Plot workspace`}>
          {picture}
        </Link>
      ) : (
        <div className={frame}>{picture}</div>
      )}
      <div className="flex flex-1 flex-col gap-1.5 p-3">
        <h3 className="truncate text-sm font-semibold" title={title}>
          {title}
        </h3>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-ink-muted">{meta}</div>
        <div className="mt-auto flex flex-wrap items-center gap-1 pt-1">{actions}</div>
      </div>
    </li>
  );
}

function SavedTile({ plot }: { plot: SavedPlot }) {
  const url = useBlobUrl(plot.thumbnail);
  const key = savedKey(plot.id);
  return (
    <Tile
      to={{ id: key }}
      picture={url ? <img src={url} alt="" className="h-full w-full object-contain" /> : <Gauge />}
      title={plot.title}
      meta={
        <>
          {plot.provenance && <ProvenanceBadge p={plot.provenance} />}
          <span>{plot.json.dims}D</span>
          <span>{new Date(plot.createdAt).toLocaleString()}</span>
        </>
      }
      actions={
        <>
          <Link
            to="/plot"
            search={{ id: key }}
            className="inline-flex h-8 items-center gap-1.5 rounded-control bg-accent px-3 text-sm font-medium text-accent-ink hover:bg-accent/90 [&_svg]:size-4"
          >
            <Gauge /> Open
          </Link>
          <Link
            to="/papers"
            search={{ view: "mine" }}
            title="Open the LaTeX papers; the plot picker there inserts saved plots as figures"
            className="inline-flex h-8 items-center gap-1.5 rounded-control border px-3 text-sm hover:bg-surface-sunken [&_svg]:size-4"
          >
            <FileCode /> Insert in a LaTeX paper
          </Link>
          <span className="ml-auto" />
          <DeleteButton label={plot.title} onDelete={() => void deletePlot(plot.id)} />
        </>
      }
    />
  );
}

function ExportTile({ file }: { file: PlotExport }) {
  const url = useBlobUrl(file.format === "pdf" ? undefined : file.blob);
  const live = plotDefById.has(file.specId);
  return (
    <Tile
      to={live ? { id: file.specId } : undefined}
      picture={url ? <img src={url} alt="" className="h-full w-full object-contain" /> : <FileCode />}
      title={file.title}
      meta={
        <>
          <span className="rounded bg-surface-sunken px-1.5 py-px font-mono uppercase">{file.format}</span>
          <span>{formatBytes(file.blob.size)}</span>
          <span>{new Date(file.createdAt).toLocaleString()}</span>
        </>
      }
      actions={
        <>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void downloadBlob(file.blob, `${file.specId}.${file.format}`)}
          >
            <Download /> Download again
          </Button>
          {live && (
            <Link
              to="/plot"
              search={{ id: file.specId }}
              className="inline-flex h-8 items-center gap-1.5 rounded-control border px-3 text-sm hover:bg-surface-sunken [&_svg]:size-4"
            >
              <Gauge /> Open plot
            </Link>
          )}
          <span className="ml-auto" />
          <DeleteButton label={file.title} onDelete={() => void deleteExport(file.id)} />
        </>
      }
    />
  );
}

/** Everything kept from the Plot workspace: saved plots (live again in one click) and exported files. */
function Gallery() {
  const { tab = "saved" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const saved = useSavedPlots();
  const exports = usePlotExports();
  const [q, setQ] = useState("");
  const shownSaved = useMemo(
    () => (saved ?? []).filter((p) => matches(q, p.title, p.specId, p.provenance, p.source?.file)),
    [saved, q],
  );
  const shownExports = useMemo(
    () => (exports ?? []).filter((f) => matches(q, f.title, f.specId, f.format)),
    [exports, q],
  );
  const list = tab === "saved" ? shownSaved : shownExports;
  const empty = tab === "saved" ? saved?.length === 0 : exports?.length === 0;

  return (
    <Page
      wide
      title="Gallery"
      description="Plots you saved from the Plot workspace, and the files you exported. A saved plot opens again as a live plot."
      actions={
        <Link
          to="/plot"
          className="inline-flex h-9 items-center gap-2 rounded-control bg-accent px-4 text-sm font-medium text-accent-ink hover:bg-accent/90 [&_svg]:size-4"
        >
          <Gauge /> Plot workspace
        </Link>
      }
    >
      <div className="flex flex-wrap items-center gap-3">
        <SegmentedControl
          aria-label="Gallery section"
          value={tab}
          onValueChange={(v) => void navigate({ search: { tab: v === "exports" ? "exports" : undefined } })}
          options={[
            { value: "saved", label: `Saved plots ${saved ? saved.length : ""}` },
            { value: "exports", label: `Exports ${exports ? exports.length : ""}` },
          ]}
        />
        <div className="relative w-72 max-w-full">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-muted" />
          <Input
            size="sm"
            data-shortcut="find"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={tab === "saved" ? "Search saved plots" : "Search exports"}
            aria-label="Search the gallery"
            className="pl-8"
          />
        </div>
      </div>

      {empty ? (
        <EmptyState
          icon={tab === "saved" ? <Star /> : <ImageIcon />}
          title={tab === "saved" ? "No saved plots yet" : "No exports yet"}
          description={
            tab === "saved"
              ? "In the Plot workspace, the star in a plot's header (or Save to the gallery in the inspector) keeps the plot as it is on screen."
              : "PNG, SVG and PDF files you export from any plot are kept here (the newest 40), ready to download again."
          }
          action={
            <Link to="/plot" className="text-sm text-accent hover:underline">
              Open the Plot workspace
            </Link>
          }
        />
      ) : list.length === 0 ? (
        <p className="text-sm text-ink-muted">Nothing matches “{q.trim()}”.</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {tab === "saved"
            ? shownSaved.map((p) => <SavedTile key={p.id} plot={p} />)
            : shownExports.map((f) => <ExportTile key={f.id} file={f} />)}
        </ul>
      )}
    </Page>
  );
}
