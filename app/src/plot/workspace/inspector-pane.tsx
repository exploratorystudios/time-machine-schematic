import { Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import type { PlotRecord } from "@/agent/api";
import { Copy, Download, FileCode, ImageIcon, RotateCcw, Star } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import {
  symbols as allSymbols,
  formulaById,
  plotDefById,
  symbolColors,
  topicById,
} from "@/research/registry";
import { AboutPlot } from "@/research/ui/about-plot";
import { SourceLink } from "@/research/ui/source-link";
import { colorsFor } from "@/symbols/colors";
import type { Formula, SymbolDef } from "@/symbols/contract";
import { useSymbolHover } from "@/symbols/hover";
import { SymbolKey } from "@/symbols/key";
import { Tex } from "@/symbols/tex";
import { AnalyzeSection } from "../analyze-panel";
import type { Param, PlotSpec } from "../contract";
import { ICON_BTN, LABEL, NUM_FIELD, Segmented as Seg, Slider } from "../controls";
import type { AxisKey, Extent, Scales } from "../data";
import { type Nav, VIEWS, type ViewName } from "../engine";
import { GraphSection, isDetail } from "../graph-panel";
import { LookSections } from "../look-panel";
import { OptionPicker } from "../option-picker";
import { isLayerParam, paramLabel, paramOptions } from "../options";
import { ProvenanceBadge } from "../panels";
import type { PlotViewHandle } from "../plot-view";
import { formatNumber } from "../scale";
import { Section } from "../section";
import { type LibraryEntry, parseKey } from "./library";

/** The formulas, symbol key and colors that go with a plot. Research plots use the app-wide registry. */
export function plotMath(
  entry: LibraryEntry,
  spec: PlotSpec | null,
): { formulas: Formula[]; symbols: SymbolDef[]; colors: Record<string, string> } {
  if (entry.kind === "research") {
    const def = plotDefById.get(parseKey(entry.key).id);
    const own = (def?.formulas ?? []).map((f) => formulaById.get(f)).filter((f) => !!f);
    // A plot with no formula of its own shows its topic's (the first few).
    const formulas = own.length
      ? own
      : (topicById.get(entry.topics[0] ?? "")?.formulas ?? [])
          .map((f) => formulaById.get(f))
          .filter((f) => !!f)
          .slice(0, 3);
    const used = new Set<string>([
      ...formulas.flatMap((f) => f.symbols),
      ...[
        def?.axes.x.sym,
        def?.axes.y.sym,
        def?.axes.z?.sym,
        ...(def?.params ?? []).map((p) => p.sym),
      ].filter((s): s is string => !!s),
    ]);
    return { formulas, symbols: allSymbols.filter((s) => used.has(s.id)), colors: symbolColors };
  }
  return {
    formulas: spec?.formulas ?? [],
    symbols: spec?.symbols ?? [],
    colors: spec ? colorsFor(spec) : {},
  };
}

function ParamRow({
  p,
  value,
  sym,
  colors,
  onChange,
}: {
  p: Param;
  value: number;
  sym?: SymbolDef;
  colors: Record<string, string>;
  onChange: (v: number) => void;
}) {
  const setSym = useSymbolHover((s) => s.set);
  const step = p.step ?? (p.max - p.min) / 200;
  const clamp = (v: number) => Math.min(p.max, Math.max(p.min, v));
  const changed = Math.abs(value - p.value) > step / 1e6;
  if (paramOptions(p))
    return (
      <div className="flex flex-col gap-1.5">
        <span className={LABEL}>{paramLabel(p)}</span>
        <OptionPicker p={p} value={value} onChange={onChange} />
      </div>
    );
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: hover links the slider to its symbol in the plot
    <div
      className="flex flex-col gap-0.5"
      onMouseEnter={() => p.sym && setSym(p.sym)}
      onMouseLeave={() => p.sym && setSym(null)}
    >
      <div className="flex items-center gap-1.5 text-sm">
        {sym ? <Tex tex={`\\sym{${sym.id}}{${sym.tex}}`} colors={colors} /> : null}
        <label
          htmlFor={`param-${p.id}`}
          className={cn("min-w-0 flex-1 break-words", sym ? "text-ink-muted" : "text-ink")}
        >
          {p.label}
        </label>
        {changed && (
          <button
            type="button"
            title={`Back to ${formatNumber(p.value, step)}`}
            aria-label={`Reset ${p.label}`}
            onClick={() => onChange(p.value)}
            className={cn(ICON_BTN, "size-7 [&_svg]:size-3.5")}
          >
            <RotateCcw />
          </button>
        )}
        <input
          type="number"
          aria-label={`${p.label} value`}
          value={Number(value.toPrecision(8))}
          min={p.min}
          max={p.max}
          step={step}
          onChange={(e) => {
            const v = Number(e.target.value);
            if (e.target.value !== "" && Number.isFinite(v)) onChange(clamp(v));
          }}
          className={cn(NUM_FIELD, "w-24 px-2")}
        />
      </div>
      <Slider
        id={`param-${p.id}`}
        min={p.min}
        max={p.max}
        step={step}
        value={value}
        onChange={onChange}
        color={(p.sym && colors[p.sym]) || undefined}
      />
    </div>
  );
}

const PRESETS: ViewName[] = ["front", "right", "top", "back", "left", "bottom"];
const small =
  "h-9 rounded-control border border-line bg-surface px-2.5 text-[13px] text-ink hover:bg-surface-sunken disabled:opacity-50 aria-pressed:border-accent aria-pressed:text-accent";

/**
 * The right pane: everything about the focused plot. Parameters (his function's own inputs), View,
 * Formula with the symbol key, Source, and Export / Save.
 */
export function InspectorPane({
  entry,
  spec,
  record,
  params,
  onParam,
  onResetParams,
  heavy,
  nav,
  handle,
  scales,
  onScale,
  colormap,
  onColormap,
  overlay,
  extent,
}: {
  entry: LibraryEntry;
  spec: PlotSpec | null;
  record?: PlotRecord;
  params: Record<string, number>;
  onParam: (id: string, v: number) => void;
  onResetParams: () => void;
  /** Heavy research plots: sliders only take effect on Compute. */
  heavy?: { computed: boolean; dirty: boolean; onCompute: () => void };
  nav: Nav | null;
  handle: React.RefObject<PlotViewHandle | null>;
  scales: Scales;
  onScale: (k: AxisKey, s: "linear" | "log") => void;
  colormap: string | undefined;
  onColormap: (c: string | undefined) => void;
  /** Overlay compare: view and export act on the combined plot. */
  overlay?: boolean;
  /** What the plot draws now (the range placeholders). */
  extent?: Extent;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const math = useMemo(() => plotMath(entry, spec), [entry, spec]);
  const symById = useMemo(() => new Map(math.symbols.map((s) => [s.id, s])), [math.symbols]);
  const def = entry.kind === "research" ? plotDefById.get(parseKey(entry.key).id) : undefined;
  const allParams = spec?.params ?? entry.params;
  // The resolution param lives in the Graph section.
  const paramDefs = spec ? allParams.filter((p) => !isDetail(p)) : allParams;
  const anyChanged = allParams.some((p) => (params[p.id] ?? p.value) !== p.value);
  const live = !!spec;

  const run = async (what: string, f: () => Promise<unknown>, done?: string) => {
    setBusy(what);
    try {
      await f();
      if (done) toast.success(done);
    } catch (e) {
      toast.error(`${what} failed`, { description: String(e) });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-2" data-inspector-sections>
      {entry.kind === "research" && (
        <Section id="about" title="About this plot">
          <AboutPlot spec={spec} id={parseKey(entry.key).id} />
        </Section>
      )}
      <Section id="parameters" title="Parameters" always onReset={anyChanged ? onResetParams : undefined}>
        {paramDefs.length === 0 ? (
          <p className="text-sm text-ink-muted">
            {entry.kind === "saved"
              ? "A saved plot is a snapshot: its sliders were baked in when it was saved."
              : "This plot has no sliders."}
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            {paramDefs.map((p) => (
              <ParamRow
                key={p.id}
                p={p}
                value={params[p.id] ?? p.value}
                sym={p.sym ? symById.get(p.sym) : undefined}
                colors={math.colors}
                onChange={(v) => onParam(p.id, v)}
              />
            ))}
            {heavy && (
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant={heavy.dirty || !heavy.computed ? "primary" : "secondary"}
                  onClick={heavy.onCompute}
                >
                  {heavy.computed ? "Recompute" : "Compute"}
                </Button>
                <span className="text-[11px] text-ink-muted">
                  {heavy.dirty && heavy.computed
                    ? "Sliders changed since the last run."
                    : "Runs his full solver (a few seconds)."}
                </span>
              </div>
            )}
          </div>
        )}
        {heavy && paramDefs.length === 0 && (
          <Button size="sm" variant="secondary" onClick={heavy.onCompute}>
            {heavy.computed ? "Recompute" : "Compute"}
          </Button>
        )}
      </Section>
      {spec && (
        <GraphSection
          spec={spec}
          params={params}
          onParam={onParam}
          scales={scales}
          onScale={onScale}
          extent={extent}
          colormap={colormap}
          onColormap={onColormap}
        />
      )}
      {allParams.filter(isLayerParam).map((p) => (
        <Section key={`layers-${p.id}`} id="layers" title="Layers">
          <OptionPicker p={p} value={params[p.id] ?? p.value} onChange={(v) => onParam(p.id, v)} vertical />
        </Section>
      ))}

      {spec && <AnalyzeSection spec={spec} />}

      <Section id="view" title="View">
        {!spec ? (
          <p className="text-xs text-ink-muted">Nothing drawn yet.</p>
        ) : (
          <div className="flex flex-col gap-2.5">
            {spec.dims === 3 ? (
              <>
                <div className="grid grid-cols-3 gap-1.5">
                  {PRESETS.map((v) => (
                    <button
                      key={v}
                      type="button"
                      className={small}
                      aria-pressed={nav?.view === v}
                      disabled={!live}
                      onClick={() => handle.current?.snap(v)}
                    >
                      {VIEWS[v].label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <Seg
                    label="Projection"
                    value={nav?.ortho ? "ortho" : "persp"}
                    onChange={(v) => {
                      if ((v === "ortho") !== !!nav?.ortho) handle.current?.toggleOrtho();
                    }}
                    options={[
                      { value: "persp", label: "Perspective" },
                      { value: "ortho", label: "Ortho" },
                    ]}
                  />
                  <button
                    type="button"
                    className={cn(small, "ml-auto")}
                    onClick={() => handle.current?.frameAll()}
                  >
                    Frame all
                  </button>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <button type="button" className={small} onClick={() => handle.current?.frameAll()}>
                  Reset view
                </button>
                <span className="text-[11px] text-ink-muted">Drag to pan, click then scroll to zoom.</span>
              </div>
            )}
          </div>
        )}
      </Section>

      {spec && <LookSections spec={spec} />}

      <Section id="formula" title="Formula">
        {math.formulas.length === 0 && math.symbols.length === 0 ? (
          <p className="text-xs text-ink-muted">No formula is attached to this plot.</p>
        ) : (
          <div className="flex flex-col gap-2">
            {math.formulas.map((f) => (
              <div
                key={f.id}
                className="rounded-lg border border-line bg-surface px-2.5 py-2"
                data-formula={f.id}
              >
                <div className="flex items-baseline gap-2 text-[11px]">
                  <span className="min-w-0 flex-1 truncate font-semibold text-ink" title={f.title}>
                    {f.title}
                  </span>
                  <SourceLink source={f.source} className="shrink-0 text-[10px]" />
                </div>
                <div className="overflow-x-auto text-sm">
                  <Tex tex={f.tex} colors={math.colors} block />
                </div>
                {f.note && <p className="text-[11px] text-ink-muted">{f.note}</p>}
              </div>
            ))}
            {math.symbols.length > 0 && (
              <div className="rounded-lg border border-line bg-surface">
                <SymbolKey symbols={math.symbols} colors={math.colors} compact />
              </div>
            )}
            <p className="text-[11px] text-ink-muted">
              Hover a symbol to find it in the plot and the sliders.
            </p>
          </div>
        )}
      </Section>

      <Section id="source" title="Source">
        <div className="flex flex-col gap-1.5 text-xs">
          {(spec?.provenance ?? entry.provenance) && (
            <ProvenanceBadge p={(spec?.provenance ?? entry.provenance)!} />
          )}
          {def && <span className="font-mono text-[11px] break-words text-ink">{def.calls}</span>}
          {(def?.source ?? spec?.source) && (
            <span>
              <SourceLink source={(def?.source ?? spec?.source)!} />
            </span>
          )}
          {(def?.note ?? (entry.kind !== "research" ? spec?.note : undefined)) && (
            <p className="text-[11px] text-ink-muted">{def?.note ?? spec?.note}</p>
          )}
          {entry.topics.map((t) => (
            <Link
              key={t}
              to="/research/$topic"
              params={{ topic: t }}
              className="text-accent underline-offset-4 hover:underline"
            >
              Open topic page: {topicById.get(t)?.title ?? t}
            </Link>
          ))}
          {entry.kind === "agent" && (
            <>
              <p className="text-[11px] text-ink-muted">
                Made by the agent{record?.run_id ? ` in run ${record.run_id}` : ""}. Not one of Austin's own
                plots.
              </p>
              {Object.entries(record?.exprs ?? {}).map(([k, v]) => (
                <pre key={k} className="overflow-x-auto rounded bg-surface p-1.5 font-mono text-[10px]">
                  {`// ${k}\n${v}`}
                </pre>
              ))}
              <Link
                to="/chat"
                search={{ panel: "plots" }}
                className="text-accent underline-offset-4 hover:underline"
              >
                Open the agent's plots in Chat
              </Link>
            </>
          )}
          {entry.kind === "saved" && entry.createdAt && (
            <p className="text-[11px] text-ink-muted">Saved {new Date(entry.createdAt).toLocaleString()}.</p>
          )}
          {entry.kind === "saved" && spec && plotDefById.has(spec.id) && (
            <Link
              to="/plot"
              search={{ id: spec.id }}
              className="text-accent underline-offset-4 hover:underline"
            >
              Open the live model it was saved from
            </Link>
          )}
        </div>
      </Section>

      <Section id="export" title="Export and save">
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-3 gap-1">
            {(["png", "svg", "pdf"] as const).map((f) => (
              <Button
                key={f}
                size="sm"
                variant="secondary"
                disabled={!live || busy != null}
                onClick={() =>
                  run(
                    `Export ${f.toUpperCase()}`,
                    () =>
                      handle.current?.exportAs(f) ?? Promise.reject(new Error("the plot is not drawn yet")),
                  )
                }
              >
                <Download /> {f.toUpperCase()}
              </Button>
            ))}
          </div>
          <Button
            size="sm"
            variant="secondary"
            disabled={!live || busy != null}
            onClick={() =>
              run(
                "Save",
                () => handle.current?.save() ?? Promise.reject(new Error("the plot is not drawn yet")),
                "Saved to the gallery",
              )
            }
          >
            <Star /> {overlay ? "Save this overlay to the gallery" : "Save to the gallery"}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              run("Copy link", () => navigator.clipboard.writeText(window.location.href), "Link copied")
            }
          >
            <Copy /> Copy link to this view
          </Button>
          <div className="flex flex-col gap-1 pt-1 text-xs">
            <Link
              to="/gallery"
              className="flex items-center gap-1.5 text-accent hover:underline [&_svg]:size-3.5"
            >
              <ImageIcon /> Gallery of saved plots and exports
            </Link>
            <Link
              to="/papers"
              search={{ view: "mine" }}
              className="flex items-center gap-1.5 text-accent hover:underline [&_svg]:size-3.5"
            >
              <FileCode /> Insert in a LaTeX paper
            </Link>
          </div>
        </div>
      </Section>
    </div>
  );
}
