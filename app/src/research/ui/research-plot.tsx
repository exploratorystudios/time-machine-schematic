import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { PlotView } from "@/plot";
import type { PlotSpec } from "@/plot/contract";
import { makeSpec, type PlotDef } from "../plots";
import { symbolColors } from "../registry";
import { AboutPlot } from "./about-plot";
import { SourceLink } from "./source-link";
import { labGet, useResearch } from "./use-research";

/** The plot workspace, opened on this plot with the same control values. */
export function workspaceHref(def: PlotDef): string {
  const set = (def.params ?? []).map((p) => `${p.id}:${p.value}`).join(",");
  return `/plot?id=${encodeURIComponent(def.id)}${set ? `&p=${set}` : ""}`;
}

/** A plot that opens with some of its controls already set (a part page's view of a shared scene). */
export function withParams(def: PlotDef, params?: Record<string, number>): PlotDef {
  if (!params || !Object.keys(params).length) return def;
  return {
    ...def,
    params: (def.params ?? []).map((p) => (p.id in params ? { ...p, value: params[p.id] as number } : p)),
  };
}

/** One of his models, plotted live. Heavy ones (crystal solves) wait for a click. */
export function ResearchPlot({
  def,
  height = 380,
  title,
  about = true,
}: {
  def: PlotDef;
  height?: number;
  /** A heading instead of the plot's own title. */
  title?: string;
  /** Show the "About this plot" panel (open). */
  about?: boolean;
}) {
  // Drawn only while near the viewport: a topic can hold many 3D plots, and each one is a GPU context.
  const card = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = card.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setNear(!!e?.isIntersecting), { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const { ready, error } = useResearch(def);
  const [go, setGo] = useState(!def.heavy);
  const [{ spec, failed }, setResult] = useState<{ spec: PlotSpec | null; failed: string | null }>({
    spec: null,
    failed: null,
  });
  useEffect(() => {
    if (!ready || !go) return;
    // Let the spinner paint before his heavier solves run on this thread.
    const id = setTimeout(() => {
      try {
        setResult({ spec: makeSpec(def, labGet), failed: null });
      } catch (e) {
        setResult({ spec: null, failed: (e as Error).message });
      }
    }, 16);
    return () => clearTimeout(id);
  }, [ready, go, def]);

  return (
    <Card ref={card} className="overflow-hidden p-0" data-plot={def.id}>
      <div className="px-4 pt-3 text-sm font-semibold text-ink">{title ?? def.title}</div>
      <div className="px-2 py-2">
        {error || failed ? (
          <p className="px-2 text-sm text-bad">{error ?? failed}</p>
        ) : spec && !near ? (
          <div style={{ height }} />
        ) : spec ? (
          // On a reading page the plot is one block of the page: no side panels with their own
          // scrollbars (they trapped the mouse wheel), and the wheel scrolls the page until the
          // plot is clicked. The panels are one click away (T, N), and the workspace has them all.
          <PlotView spec={spec} colors={symbolColors} height={height} outliner={false} properties={false} />
        ) : !go ? (
          <div className="flex h-40 flex-col items-center justify-center gap-2 text-sm text-ink-muted">
            <p className="font-semibold text-ink">{def.title}</p>
            <p>This one runs his full solver several times (a few seconds).</p>
            <Button variant="secondary" onClick={() => setGo(true)}>
              Compute
            </Button>
          </div>
        ) : (
          <div className="flex h-40 items-center justify-center">
            <Spinner />
          </div>
        )}
      </div>
      <details open={about} className="border-t border-line px-4 py-3" data-about>
        <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wider text-ink-muted">
          About this plot
        </summary>
        <div className="pt-2">
          <AboutPlot spec={spec} id={def.id} />
        </div>
      </details>
      <div className="space-y-0.5 border-t border-line px-4 py-2 text-xs text-ink-muted">
        <p>
          <span className="font-mono">{def.calls}</span>
        </p>
        <p>
          Source: <SourceLink source={def.source} />
        </p>
        <p>
          <a href={workspaceHref(def)} className="text-accent hover:underline">
            Open in Plot workspace
          </a>
        </p>
      </div>
    </Card>
  );
}
