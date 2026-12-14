// The "Graph" section every plot shows first: resolution, axis ranges and scales, playback,
// colormap and color range. Shared by PlotView's own panel and the workspace inspector.
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Play, RotateCcw, Square } from "@/components/icons";
import { cn } from "@/lib/utils";
import { COLORMAPS, cssColor, sampleColormap } from "./colormap";
import type { Param, PlotSpec } from "./contract";
import { ICON_BTN, LABEL, NUM_FIELD, Segmented, Slider, VALUE } from "./controls";
import type { AxisKey, Extent, Scales } from "./data";
import { OptionPicker } from "./option-picker";
import { type Range, stepPlot, usePlaying, usePlotPrefs } from "./prefs";
import { formatNumber } from "./scale";
import { Section } from "./section";
import { isGrid } from "./style";

/** The reserved resolution param (`RESOLUTION` in research/plot-def.ts). */
export const DETAIL = "detail";
export const isDetail = (p: Param) => p.id === DETAIL;

const SPEED_MIN = 0.1;
const SPEED_MAX = 8;

/** Min and max as number inputs that commit on Enter or blur; empty both to follow the data. */
function RangeInputs({
  value,
  placeholder,
  label,
  onCommit,
}: {
  value?: Range;
  placeholder: [string, string];
  label: string;
  onCommit: (r: Range | undefined) => void;
}) {
  const [lo, setLo] = useState(value ? String(value[0]) : "");
  const [hi, setHi] = useState(value ? String(value[1]) : "");
  useEffect(() => {
    setLo(value ? String(value[0]) : "");
    setHi(value ? String(value[1]) : "");
  }, [value]);
  const commit = () => {
    if (lo.trim() === "" && hi.trim() === "") return onCommit(undefined);
    const a = lo.trim() === "" ? Number(placeholder[0]) : Number(lo);
    const b = hi.trim() === "" ? Number(placeholder[1]) : Number(hi);
    if (Number.isFinite(a) && Number.isFinite(b) && a !== b) onCommit([a, b]);
  };
  // Unset, the boxes show what is drawn now (muted) so the range is readable at a glance.
  const cls = cn(NUM_FIELD, "w-0 flex-1 placeholder:text-ink-muted");
  const key = (e: React.KeyboardEvent<HTMLInputElement>) => e.key === "Enter" && e.currentTarget.blur();
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1.5">
      <input
        aria-label={`${label} min`}
        inputMode="decimal"
        value={lo}
        placeholder={placeholder[0]}
        onChange={(e) => setLo(e.target.value)}
        onBlur={commit}
        onKeyDown={key}
        className={cls}
      />
      <span className="text-xs text-ink-muted">to</span>
      <input
        aria-label={`${label} max`}
        inputMode="decimal"
        value={hi}
        placeholder={placeholder[1]}
        onChange={(e) => setHi(e.target.value)}
        onBlur={commit}
        onKeyDown={key}
        className={cls}
      />
    </div>
  );
}

const small = (v: number) => formatNumber(Number(v.toPrecision(4)));

export function GraphSection({
  spec,
  panel,
  params,
  onParam,
  scales,
  onScale,
  extent,
  axisColor,
  colormap,
  onColormap,
  clock,
  onResetTime,
}: {
  spec: PlotSpec;
  panel?: boolean;
  params: Record<string, number>;
  onParam: (id: string, v: number) => void;
  scales: Scales;
  onScale: (k: AxisKey, s: "linear" | "log") => void;
  /** What is drawn now, in each axis' working space (log10 on log axes): the range placeholders. */
  extent?: Extent;
  axisColor?: Partial<Record<AxisKey, string>>;
  colormap?: string;
  onColormap: (c: string | undefined) => void;
  /** The time readout, when the panel can see the clock. */
  clock?: React.ReactNode;
  onResetTime?: () => void;
}) {
  const { prefs, patch } = usePlotPrefs(spec.id);
  const playing = usePlaying((s) => s.on[spec.id]) ?? !!spec.animate;
  const setPlaying = usePlaying((s) => s.set);
  const detail = spec.params?.find(isDetail);
  const grids = spec.series.some(isGrid) || !!spec.build;
  const colored = spec.series.some(
    (s) => isGrid(s) || ("c" in s && s.c) || (s.kind === "vectors" && s.colorBy),
  );
  const axes = (["x", "y", "z"] as AxisKey[]).filter((k) => spec.axes[k] && (k !== "z" || spec.dims === 3));
  const speed = prefs.speed ?? 1;
  const pad = panel ? "px-2.5" : "";
  const shown = (k: AxisKey, v: number) => ((scales[k] ?? spec.axes[k]?.scale) === "log" ? 10 ** v : v);
  const changed = !!(prefs.range && Object.keys(prefs.range).length) || !!prefs.cRange || !!prefs.smooth;

  return (
    <Section
      id="graph"
      title="Graph"
      panel={panel}
      onReset={
        changed || speed !== 1
          ? () => patch({ range: undefined, cRange: undefined, smooth: undefined, speed: undefined })
          : undefined
      }
    >
      <div className={cn("flex flex-col gap-4 text-sm", pad)} data-graph-section>
        {detail ? (
          <div className="flex flex-col gap-1.5">
            <span className={LABEL}>Resolution (samples of his function)</span>
            <OptionPicker
              p={detail}
              value={params[detail.id] ?? detail.value}
              onChange={(v) => onParam(detail.id, v)}
            />
          </div>
        ) : grids ? (
          <label
            className="flex cursor-pointer items-center gap-2"
            title="Display only: the samples are unchanged"
          >
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-ink">Smooth between samples</span>
              <span className="text-xs leading-tight text-ink-muted">
                Interpolates the drawn colors; no new values are computed.
              </span>
            </span>
            <input
              type="checkbox"
              checked={!!prefs.smooth}
              onChange={(e) => patch({ smooth: e.target.checked || undefined })}
              className="size-4 accent-[var(--accent)]"
            />
          </label>
        ) : null}

        {spec.animate && (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-1">
              <button
                type="button"
                title={playing ? "Pause (space)" : "Play (space)"}
                aria-label={playing ? "Pause" : "Play"}
                onClick={() => setPlaying(spec.id, !playing)}
                className={cn(ICON_BTN, "bg-surface-sunken text-ink")}
              >
                {playing ? <Square /> : <Play />}
              </button>
              <button
                type="button"
                title="One frame back"
                aria-label="Step back"
                onClick={() => stepPlot(spec.id, -1)}
                className={ICON_BTN}
              >
                <ChevronLeft />
              </button>
              <button
                type="button"
                title="One frame forward"
                aria-label="Step forward"
                onClick={() => stepPlot(spec.id, 1)}
                className={ICON_BTN}
              >
                <ChevronRight />
              </button>
              {onResetTime && (
                <button
                  type="button"
                  title="Back to t = 0"
                  aria-label="Back to t = 0"
                  onClick={onResetTime}
                  className={ICON_BTN}
                >
                  <RotateCcw />
                </button>
              )}
              <span className="ml-auto">{clock}</span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="flex items-baseline">
                <span className="flex-1 text-ink">Speed</span>
                <span className={VALUE}>{small(speed)}×</span>
              </span>
              <Slider
                aria-label="Speed"
                min={Math.log(SPEED_MIN)}
                max={Math.log(SPEED_MAX)}
                step={0.01}
                value={Math.log(speed)}
                onChange={(lv) => {
                  const v = Math.exp(lv);
                  // Snap near 1× so the normal speed is easy to land on.
                  patch({ speed: Math.abs(v - 1) < 0.04 ? undefined : Number(v.toPrecision(2)) });
                }}
              />
            </div>
          </div>
        )}

        {colored && (
          <div className="flex flex-col gap-1.5">
            <span className={LABEL}>Colormap</span>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                aria-pressed={!colormap}
                onClick={() => onColormap(undefined)}
                className="h-9 rounded-control border border-line bg-surface px-1 text-[13px] text-ink hover:bg-surface-sunken aria-pressed:border-accent aria-pressed:text-accent"
              >
                Plot's own
              </button>
              {Object.keys(COLORMAPS).map((name) => (
                <button
                  key={name}
                  type="button"
                  title={name}
                  aria-label={`Colormap ${name}`}
                  aria-pressed={colormap === name}
                  onClick={() => onColormap(name)}
                  className={cn(
                    "h-9 rounded-control border",
                    colormap === name ? "border-accent ring-2 ring-accent" : "border-line",
                  )}
                  style={{
                    background: `linear-gradient(90deg,${[0, 0.25, 0.5, 0.75, 1]
                      .map((t) => cssColor(sampleColormap(name, t)))
                      .join(",")})`,
                  }}
                />
              ))}
            </div>
            <span className={cn(LABEL, "mt-1.5")}>Color range</span>
            <div className="flex items-center gap-1">
              <RangeInputs
                label="Color range"
                value={prefs.cRange}
                placeholder={["auto", "auto"]}
                onCommit={(v) => patch({ cRange: v })}
              />
              <button
                type="button"
                title="Color range from the data"
                aria-label="Reset color range"
                disabled={!prefs.cRange}
                onClick={() => patch({ cRange: undefined })}
                className={ICON_BTN}
              >
                <RotateCcw />
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-3">
          {axes.map((k) => {
            const a = spec.axes[k]!;
            const sc = scales[k] ?? a.scale ?? "linear";
            const e = extent?.[k];
            const ph: [string, string] = e ? [small(shown(k, e[0])), small(shown(k, e[1]))] : ["min", "max"];
            const r = prefs.range?.[k];
            return (
              <div key={k} className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2">
                  <span className="w-3 font-mono text-ink-muted uppercase">{k}</span>
                  <span className="min-w-0 flex-1 break-words font-medium" style={{ color: axisColor?.[k] }}>
                    {a.label}
                  </span>
                  <Segmented
                    label={`${k} axis`}
                    value={sc}
                    onChange={(s) => onScale(k, s)}
                    options={[
                      { value: "linear", label: "lin", title: "Linear scale" },
                      { value: "log", label: "log", title: "Log scale" },
                    ]}
                  />
                </div>
                <div className="flex items-center gap-1 pl-5">
                  <RangeInputs
                    label={`${k} range`}
                    value={r}
                    placeholder={ph}
                    onCommit={(v) => patch({ range: { ...prefs.range, [k]: v } })}
                  />
                  <button
                    type="button"
                    title={`Follow the data on ${k}`}
                    aria-label={`Reset ${k} range`}
                    disabled={!r}
                    onClick={() => patch({ range: { ...prefs.range, [k]: undefined } })}
                    className={ICON_BTN}
                  >
                    <RotateCcw />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Section>
  );
}
