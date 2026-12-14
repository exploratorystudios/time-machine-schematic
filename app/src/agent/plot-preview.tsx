import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import type { Axis, PlotJSON, Series } from "@/plot/contract";
import { PALETTE } from "@/symbols/contract";
import type { PlotRecord } from "./api";

const W = 560;
const H = 300;
const PAD = { l: 64, r: 16, t: 12, b: 40 };

type XY = Extract<Series, { kind: "line" | "points" }>;
const isXY = (s: Series): s is XY => s.kind === "line" || s.kind === "points";
const arr = (v: ArrayLike<number>) => Array.from(v);

function scaler(axis: Axis, values: number[], size: number, flip: boolean) {
  const log = axis.scale === "log";
  const t = (v: number) => (log ? Math.log10(v) : v);
  const usable = values.filter((v) => Number.isFinite(v) && (!log || v > 0)).map(t);
  let lo = axis.range ? t(axis.range[0]) : Math.min(...usable);
  let hi = axis.range ? t(axis.range[1]) : Math.max(...usable);
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) [lo, hi] = [0, 1];
  if (lo === hi) [lo, hi] = [lo - 1, hi + 1];
  const f = (v: number) => {
    const u = (t(v) - lo) / (hi - lo);
    return flip ? size - u * size : u * size;
  };
  const ticks = Array.from({ length: 5 }, (_, i) => {
    const u = lo + ((hi - lo) * i) / 4;
    return log ? 10 ** u : u;
  });
  return { f, ticks, log };
}

const fmt = (v: number) =>
  Math.abs(v) >= 1e4 || (Math.abs(v) < 1e-2 && v !== 0)
    ? v.toExponential(1)
    : Number(v.toPrecision(3)).toString();

/**
 * A lightweight 2D preview of a PlotJSON (line, points, hline) so agent plots show inline before the
 * plot engine lands. Surfaces, heatmaps, vectors and meshes show their data summary instead.
 */
export function PlotPreview({ plot }: { plot: PlotJSON }) {
  const xy = plot.series.filter(isXY);
  const hl = plot.series.filter((s): s is Extract<Series, { kind: "hline" }> => s.kind === "hline");
  const other = plot.series.filter((s) => !isXY(s) && s.kind !== "hline");
  const geo = useMemo(() => {
    if (!xy.length || plot.dims === 3) return null;
    const xs = xy.flatMap((s) => arr(s.x));
    const ys = [...xy.flatMap((s) => arr(s.y)), ...hl.map((h) => h.y)];
    return {
      x: scaler(plot.axes.x, xs, W - PAD.l - PAD.r, false),
      y: scaler(plot.axes.y, ys, H - PAD.t - PAD.b, true),
    };
  }, [plot, xy, hl]);

  if (!geo)
    return (
      <p className="text-xs text-ink-muted">
        {plot.dims === 3 ? "3D plot" : "Field plot"}: {other.map((s) => `${s.kind} “${s.label}”`).join(", ")}.
        Renders in the plot engine once it's merged; the data is in the JSON below.
      </p>
    );
  const pt = (x: number, y: number) => `${PAD.l + geo.x.f(x)},${PAD.t + geo.y.f(y)}`;
  const ok = (v: number, log: boolean) => Number.isFinite(v) && (!log || v > 0);
  return (
    <figure className="flex flex-col gap-2">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full max-w-[640px] text-ink-muted"
        role="img"
        aria-label={plot.title}
      >
        {geo.y.ticks.map((t) => (
          <g key={`y${t}`}>
            <line
              x1={PAD.l}
              x2={W - PAD.r}
              y1={PAD.t + geo.y.f(t)}
              y2={PAD.t + geo.y.f(t)}
              stroke="currentColor"
              strokeOpacity={0.12}
            />
            <text x={PAD.l - 6} y={PAD.t + geo.y.f(t) + 3} textAnchor="end" fontSize={10} fill="currentColor">
              {fmt(t)}
            </text>
          </g>
        ))}
        {geo.x.ticks.map((t) => (
          <text
            key={`x${t}`}
            x={PAD.l + geo.x.f(t)}
            y={H - PAD.b + 14}
            textAnchor="middle"
            fontSize={10}
            fill="currentColor"
          >
            {fmt(t)}
          </text>
        ))}
        <text
          x={PAD.l + (W - PAD.l - PAD.r) / 2}
          y={H - 6}
          textAnchor="middle"
          fontSize={11}
          fill="currentColor"
        >
          {plot.axes.x.label}
          {plot.axes.x.unit ? ` (${plot.axes.x.unit})` : ""}
        </text>
        <text
          x={12}
          y={PAD.t + (H - PAD.t - PAD.b) / 2}
          fontSize={11}
          fill="currentColor"
          textAnchor="middle"
          transform={`rotate(-90 12 ${PAD.t + (H - PAD.t - PAD.b) / 2})`}
        >
          {plot.axes.y.label}
          {plot.axes.y.unit && plot.axes.y.unit !== "1" ? ` (${plot.axes.y.unit})` : ""}
        </text>
        {hl.map((h) => (
          <line
            key={h.label}
            x1={PAD.l}
            x2={W - PAD.r}
            y1={PAD.t + geo.y.f(h.y)}
            y2={PAD.t + geo.y.f(h.y)}
            stroke={h.bad ? "var(--color-bad, #E24B4A)" : "currentColor"}
            strokeDasharray="4 3"
          />
        ))}
        {xy.map((s, i) => {
          const color = PALETTE[i % PALETTE.length];
          const pts = arr(s.x)
            .map((x, j) => [x, arr(s.y)[j] ?? Number.NaN] as const)
            .filter(([x, y]) => ok(x, geo.x.log) && ok(y, geo.y.log));
          return s.kind === "line" ? (
            <polyline
              key={s.label}
              fill="none"
              stroke={color}
              strokeWidth={1.6}
              strokeDasharray={s.dashed ? "5 4" : undefined}
              points={pts.map(([x, y]) => pt(x, y)).join(" ")}
            />
          ) : (
            <g key={s.label} fill={color}>
              {pts.map(([x, y]) => {
                const [cx, cy] = pt(x, y).split(",");
                return <circle key={`${x},${y}`} cx={cx} cy={cy} r={s.size ?? 2.5} />;
              })}
            </g>
          );
        })}
      </svg>
      <figcaption className="flex flex-wrap gap-3 text-xs">
        {xy.map((s, i) => (
          <span key={s.label} className="flex items-center gap-1.5">
            <span className="h-0.5 w-4" style={{ background: PALETTE[i % PALETTE.length] }} />
            {s.label}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

const PROVENANCE = {
  "computed-from-austins-model": { label: "Computed from Austin's model", tone: "good" },
  measured: { label: "Measured", tone: "good" },
  "agent-generated": { label: "Agent-generated data", tone: "warn" },
} as const;

/** An agent plot as the chat and the entities page show it: preview, provenance, how it was computed. */
export function AgentPlotCard({ record }: { record: PlotRecord }) {
  const [json, setJson] = useState(false);
  const p = record.plot;
  const prov = PROVENANCE[p.provenance ?? "agent-generated"];
  return (
    <div className="flex flex-col gap-3 rounded-surface border bg-surface-raised p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-sm">{p.title}</span>
        <Badge tone={prov.tone}>{prov.label}</Badge>
        <Badge>Agent plot · not Austin's</Badge>
      </div>
      <PlotPreview plot={p} />
      {p.note && <p className="text-xs text-ink-muted">{p.note}</p>}
      <details className="text-xs" onToggle={(e) => setJson((e.target as HTMLDetailsElement).open)}>
        <summary className="cursor-pointer text-ink-muted">How it was computed · {record.id}</summary>
        {Object.entries(record.exprs).map(([k, v]) => (
          <pre key={k} className="mt-2 overflow-x-auto rounded bg-surface-sunken p-2 font-mono text-[11px]">
            {`// ${k}, evaluated by tm-eval against lab/*.js\n${v}`}
          </pre>
        ))}
        {json && (
          <pre className="mt-2 max-h-64 overflow-auto rounded bg-surface-sunken p-2 font-mono text-[11px]">
            {JSON.stringify(
              p,
              (_, v) => (Array.isArray(v) && v.length > 12 ? [...v.slice(0, 12), `… ${v.length} values`] : v),
              2,
            )}
          </pre>
        )}
      </details>
    </div>
  );
}
