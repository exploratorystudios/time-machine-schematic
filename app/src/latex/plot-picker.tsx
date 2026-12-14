import { useEffect, useState } from "react";
import { ImageIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import type { PlotJSON } from "@/plot/contract";
import { latexApi } from "./api";
import { type PlotFactory, plotComment, plotEngine, plotFactories } from "./plots";
import { escapeText, type FigureAttrs } from "./tex-doc";

type Choice =
  | { kind: "stored"; plot: PlotJSON }
  | { kind: "factory"; factory: PlotFactory }
  | { kind: "file"; file: File };

const slug = (s: string) => s.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "plot";

/** Renders a stored plot or one of Austin's plot factories, uploads it into figures/, and
 * hands back the figure node attributes. Also refreshes the agent's export of that plot. */
export async function exportPlotToPaper(
  paperId: string,
  plotId: string,
  format: "pdf" | "png",
): Promise<{ path: string; plot: PlotJSON }> {
  const eng = await plotEngine();
  if (!eng) throw new Error("The plot engine isn't available in this build yet");
  let plot: PlotJSON | undefined = await eng.getPlot(plotId);
  if (!plot) {
    const f = (await plotFactories()).find((x) => x.id === plotId);
    if (f) plot = (await f.build()) as PlotJSON;
  }
  if (!plot) throw new Error(`No stored plot or factory named ${plotId}`);
  const blob = await eng.exportPlot(plot, { width: 1200, height: 800, format });
  const { path } = await latexApi.addFigure(paperId, `plot-${slug(plotId)}.${format}`, blob);
  void latexApi
    .putPlotExport(
      plotId,
      plot.title,
      plot.provenance ?? "",
      format === "pdf" ? blob : undefined,
      format === "png" ? blob : undefined,
    )
    .catch(() => undefined);
  return { path, plot };
}

export function PlotPicker({
  open,
  onOpenChange,
  paperId,
  onInsert,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  paperId: string;
  onInsert: (attrs: FigureAttrs) => void;
}) {
  const [stored, setStored] = useState<PlotJSON[]>([]);
  const [factories, setFactories] = useState<PlotFactory[]>([]);
  const [engineReady, setEngineReady] = useState(false);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [caption, setCaption] = useState("");
  const [format, setFormat] = useState<"pdf" | "png">("pdf");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setChoice(null);
    setCaption("");
    void plotEngine().then(async (eng) => {
      setEngineReady(!!eng);
      setStored(eng ? await eng.listPlots().catch(() => []) : []);
    });
    void plotFactories().then(setFactories);
  }, [open]);

  const pick = (c: Choice, title: string) => {
    setChoice(c);
    setCaption(escapeText(title));
  };

  const insert = async () => {
    if (!choice) return;
    setBusy(true);
    try {
      let attrs: FigureAttrs;
      if (choice.kind === "file") {
        const { path } = await latexApi.addFigure(paperId, choice.file.name, choice.file);
        attrs = {
          src: path,
          options: "width=0.85\\linewidth",
          caption,
          label: `fig:${slug(choice.file.name.replace(/\.\w+$/, "")).toLowerCase()}`,
          placement: "htbp",
          centered: true,
          comment: `file: ${choice.file.name} | uploaded ${new Date().toISOString().slice(0, 10)}`,
        };
      } else {
        const id = choice.kind === "stored" ? choice.plot.id : choice.factory.id;
        const { path, plot } = await exportPlotToPaper(paperId, id, format);
        attrs = {
          src: path,
          options: "width=0.85\\linewidth",
          caption,
          label: `fig:${slug(id).toLowerCase()}`,
          placement: "htbp",
          centered: true,
          comment: plotComment(plot),
        };
      }
      onInsert(attrs);
      onOpenChange(false);
    } catch (e) {
      toast.error(String(e));
    } finally {
      setBusy(false);
    }
  };

  const row = (key: string, title: string, sub: string, active: boolean, onClick: () => void) => (
    <button
      type="button"
      key={key}
      onClick={onClick}
      className={cn(
        "flex w-full flex-col items-start rounded-item px-3 py-2 text-left text-sm hover:bg-surface-sunken",
        active && "bg-surface-sunken ring-1 ring-accent",
      )}
    >
      <span className="font-medium">{title}</span>
      <span className="text-xs text-ink-muted">{sub}</span>
    </button>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Insert plot</DialogTitle>
          <DialogDescription>
            The plot is rendered to {format.toUpperCase()}, saved in the paper's figures/ folder, and its
            provenance goes in a source comment.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-4">
          <div className="grid max-h-80 grid-cols-2 gap-4 overflow-y-auto">
            <section>
              <h3 className="mb-1 text-xs font-semibold text-ink-muted uppercase">Stored plots</h3>
              {!engineReady && <p className="text-xs text-ink-muted">Plot engine not in this build yet.</p>}
              {engineReady && stored.length === 0 && (
                <p className="text-xs text-ink-muted">No saved plots yet.</p>
              )}
              {stored.map((p) =>
                row(
                  p.id,
                  p.title,
                  p.provenance ?? "",
                  choice?.kind === "stored" && choice.plot.id === p.id,
                  () => pick({ kind: "stored", plot: p }, p.title),
                ),
              )}
            </section>
            <section>
              <h3 className="mb-1 text-xs font-semibold text-ink-muted uppercase">Austin's plot factories</h3>
              {factories.length === 0 && <p className="text-xs text-ink-muted">None registered yet.</p>}
              {factories.map((f) =>
                row(
                  f.id,
                  f.title,
                  "computed from Austin's model",
                  choice?.kind === "factory" && choice.factory.id === f.id,
                  () => pick({ kind: "factory", factory: f }, f.title),
                ),
              )}
            </section>
          </div>
          <label className="flex cursor-pointer items-center gap-2 rounded-item border border-dashed px-3 py-2 text-sm hover:bg-surface-sunken">
            <ImageIcon className="size-4" />
            {choice?.kind === "file" ? choice.file.name : "Or upload an image or PDF figure…"}
            <input
              type="file"
              accept=".png,.jpg,.jpeg,.pdf"
              className="hidden"
              data-testid="figure-upload"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) pick({ kind: "file", file: f }, f.name.replace(/\.\w+$/, ""));
              }}
            />
          </label>
          <div className="flex items-center gap-3">
            <Input
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Caption"
              className="flex-1"
            />
            {choice?.kind !== "file" && (
              <SegmentedControl
                aria-label="Format"
                size="sm"
                value={format}
                onValueChange={setFormat}
                options={[
                  { value: "pdf", label: "PDF" },
                  { value: "png", label: "PNG" },
                ]}
              />
            )}
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={!choice || busy} onClick={insert}>
            {busy ? "Exporting…" : "Insert"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
