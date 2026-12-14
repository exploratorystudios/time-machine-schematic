import { useState } from "react";
import { Eye } from "@/components/icons";
import { cn } from "@/lib/utils";
import { GREY, type SymbolDef } from "@/symbols/contract";
import { useSymbolHover } from "@/symbols/hover";
import { Tex } from "@/symbols/tex";
import { cssColor, sampleColormap } from "./colormap";
import type { Param, PlotSpec, Series } from "./contract";
import { LABEL, Slider, VALUE } from "./controls";
import { isDetail } from "./graph-panel";
import { LookSections } from "./look-panel";
import type { PlotModel } from "./model";
import { OptionPicker } from "./option-picker";
import { paramLabel, paramOptions } from "./options";
import { formatNumber } from "./scale";
import { Section } from "./section";
import { isGrid } from "./style";

const KIND: Record<Series["kind"], string> = {
  line: "line",
  points: "pts",
  surface: "surf",
  heatmap: "heat",
  vectors: "vec",
  mesh: "mesh",
  hline: "level",
};

export function PanelTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-2.5 pt-2.5 pb-1 text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
      {children}
    </div>
  );
}

function Chip({ s, color }: { s: Series; color: string }) {
  if (isGrid(s)) {
    const cm = "colormap" in s ? s.colormap : undefined;
    const g = [0, 0.33, 0.66, 1].map((t) => cssColor(sampleColormap(cm, t))).join(",");
    return (
      <span
        className="size-3 shrink-0 rounded-[3px]"
        style={{ background: `linear-gradient(135deg,${g})` }}
      />
    );
  }
  return <span className="size-3 shrink-0 rounded-[3px]" style={{ background: color }} />;
}

const OUTLINER_W = "tm-plot-outliner-w";
const OUTLINER_MIN = 160;
const OUTLINER_MAX = 420;

/** Drag the outliner's right edge to widen it; double-click goes back to the default. */
function WidthGrip({ width, onWidth }: { width: number; onWidth: (w: number) => void }) {
  const onPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const x0 = e.clientX;
    let w = width;
    const move = (ev: PointerEvent) => {
      w = Math.round(Math.min(OUTLINER_MAX, Math.max(OUTLINER_MIN, width + ev.clientX - x0)));
      onWidth(w);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      localStorage.setItem(OUTLINER_W, String(w));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: pointer-only resize grip, double-click resets
    <div
      title="Drag to resize, double-click to reset"
      onPointerDown={onPointerDown}
      onDoubleClick={() => {
        localStorage.removeItem(OUTLINER_W);
        onWidth(232);
      }}
      className="absolute inset-y-0 right-0 z-10 w-1.5 cursor-ew-resize hover:bg-accent/40"
    />
  );
}

/** Blender-style outliner: one row per series with its color chip, visibility and solo. */
export function Outliner({
  model,
  hidden,
  solo,
  hovered,
  onToggle,
  onSolo,
  onHover,
}: {
  model: PlotModel;
  hidden: Set<number>;
  solo: number | null;
  hovered: number | null;
  onToggle: (i: number) => void;
  onSolo: (i: number) => void;
  onHover: (i: number | null) => void;
}) {
  const setSym = useSymbolHover((s) => s.set);
  const [w, setW] = useState(() => {
    const saved = Number(localStorage.getItem(OUTLINER_W));
    return saved >= OUTLINER_MIN ? Math.min(saved, OUTLINER_MAX) : 232;
  });
  return (
    <div
      className="relative flex h-full shrink-0 flex-col overflow-y-auto border-r border-line bg-surface/60 text-[13px]"
      style={{ width: w }}
      data-outliner
    >
      <PanelTitle>Outliner</PanelTitle>
      <WidthGrip width={w} onWidth={setW} />
      <ul className="flex flex-col pb-2">
        {model.series.map((s, i) => {
          const off = hidden.has(i);
          const sym = "sym" in s ? s.sym : undefined;
          return (
            <li
              // biome-ignore lint/suspicious/noArrayIndexKey: series are positional
              key={i}
              onMouseEnter={() => {
                onHover(i);
                if (sym) setSym(sym);
              }}
              onMouseLeave={() => {
                onHover(null);
                setSym(null);
              }}
              className={cn(
                "group flex min-h-9 items-center gap-2 px-2.5 py-1",
                hovered === i && "bg-surface-sunken",
                solo === i && "bg-accent/10",
              )}
            >
              <Chip s={s} color={model.seriesColor[i] ?? GREY} />
              <span
                className={cn(
                  "line-clamp-2 min-w-0 flex-1 leading-snug break-words",
                  off ? "text-ink-muted line-through" : "text-ink",
                )}
                title={s.label}
              >
                {s.label}
              </span>
              <span className="hidden shrink-0 font-mono text-[10px] text-ink-muted group-hover:inline">
                {KIND[s.kind]}
              </span>
              <button
                type="button"
                title={solo === i ? "Unsolo" : "Solo"}
                onClick={() => onSolo(i)}
                className={cn(
                  "grid size-7 shrink-0 place-items-center rounded-control text-[11px] font-bold",
                  solo === i
                    ? "bg-accent text-accent-ink"
                    : "text-ink-muted opacity-0 group-hover:opacity-100 hover:bg-ink/10",
                )}
              >
                S
              </button>
              <button
                type="button"
                title={off ? "Show" : "Hide"}
                onClick={() => onToggle(i)}
                className={cn(
                  "grid size-7 shrink-0 place-items-center rounded-control hover:bg-ink/10 [&_svg]:size-4",
                  off ? "text-ink-muted/50" : "text-ink-muted",
                )}
              >
                <Eye />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ParamRow({
  p,
  value,
  color,
  sym,
  colors,
  onChange,
}: {
  p: Param;
  value: number;
  color?: string;
  sym?: SymbolDef;
  colors: Record<string, string>;
  onChange: (v: number) => void;
}) {
  const setSym = useSymbolHover((s) => s.set);
  const step = p.step ?? (p.max - p.min) / 200;
  if (paramOptions(p))
    return (
      <div className="flex flex-col gap-1.5 px-2.5 py-1.5">
        <span className={cn(LABEL, "break-words")}>{paramLabel(p)}</span>
        <OptionPicker p={p} value={value} onChange={onChange} />
      </div>
    );
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: hover links the slider to its symbol in the plot
    <div
      className="flex flex-col gap-0.5 px-2.5 py-1.5"
      onMouseEnter={() => p.sym && setSym(p.sym)}
      onMouseLeave={() => p.sym && setSym(null)}
    >
      <span className="flex items-baseline gap-1.5 text-sm">
        {sym ? <Tex tex={`\\sym{${sym.id}}{${sym.tex}}`} colors={colors} /> : null}
        <span className={cn("min-w-0 flex-1 break-words", sym ? "text-ink-muted" : "text-ink")}>
          {p.label}
        </span>
        <span className={VALUE}>{formatNumber(value, step)}</span>
      </span>
      <Slider
        aria-label={p.label}
        min={p.min}
        max={p.max}
        step={step}
        value={value}
        onChange={onChange}
        color={color}
      />
    </div>
  );
}

/** The N panel: sliders from `spec.params`, play/pause when animated, axis scales, provenance. */
export function Properties({
  spec,
  model,
  params,
  onParam,
  onResetParams,
  graph,
  extra,
}: {
  spec: PlotSpec;
  model: PlotModel;
  params: Record<string, number>;
  onParam: (id: string, v: number) => void;
  onResetParams: () => void;
  /** The Graph section, after Parameters. */
  graph: React.ReactNode;
  /** Sections after Parameters (Analyze). */
  extra?: React.ReactNode;
}) {
  const symById = new Map((spec.symbols ?? []).map((s) => [s.id, s]));
  const own = (spec.params ?? []).filter((p) => !isDetail(p));
  return (
    <div className="flex h-full w-72 shrink-0 flex-col overflow-y-auto border-l border-line bg-surface/60">
      {own.length ? (
        <Section id="parameters" title="Parameters" always panel onReset={onResetParams}>
          {own.map((p) => (
            <ParamRow
              key={p.id}
              p={p}
              value={params[p.id] ?? p.value}
              color={p.sym ? model.symbolColors[p.sym] : undefined}
              sym={p.sym ? symById.get(p.sym) : undefined}
              colors={model.symbolColors}
              onChange={(v) => onParam(p.id, v)}
            />
          ))}
        </Section>
      ) : null}
      {graph}
      {extra}
      <LookSections spec={spec} panel />
      {(spec.provenance || spec.byUser || spec.source || spec.note) && (
        <Section id="source" title="Source" panel>
          <div className="flex flex-col gap-1 px-2.5 pb-1 text-[11px] text-ink-muted">
            {(spec.provenance || spec.byUser) && <ProvenanceBadge p={spec.provenance ?? "user"} />}
            {spec.source && (
              <span className="font-mono break-all">
                {spec.source.file}
                {spec.source.lines ? `:${spec.source.lines[0]}-${spec.source.lines[1]}` : ""}
              </span>
            )}
            {spec.note && <span>{spec.note}</span>}
          </div>
        </Section>
      )}
    </div>
  );
}

const PROV: Record<NonNullable<PlotSpec["provenance"]>, [string, string]> = {
  "computed-from-austins-model": ["computed from Austin's model", "#378ADD"],
  measured: ["measured", "#1D9E75"],
  "agent-generated": ["agent-generated", "#BA7517"],
};
const USER: [string, string] = ["your formula, not Austin's", "#C2477A"];

export function ProvenanceBadge({ p }: { p: NonNullable<PlotSpec["provenance"]> | "user" }) {
  const [label, c] = p === "user" ? USER : PROV[p];
  return (
    <span
      className="inline-flex w-fit shrink-0 items-center gap-1 rounded-full px-1.5 py-px text-[10px] font-medium whitespace-nowrap"
      style={{ color: c, background: `${c}1a` }}
    >
      <span className="size-1.5 rounded-full" style={{ background: c }} />
      {label}
    </span>
  );
}
