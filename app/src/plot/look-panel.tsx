// Display, Lighting and Material sections for a plot's side panel (PlotView's and the workspace's).
import { cn } from "@/lib/utils";
import { type Look, MATERIAL_PRESETS, type PlotSpec } from "./contract";
import { usePlotLook } from "./look";
import { presetOf, QUALITY_PRESETS, type QualityPreset, useQuality } from "./quality";
import { Section } from "./section";
import { type Background, useStage } from "./stage";

function Row({
  label,
  value,
  min = 0,
  max = 1,
  step = 0.01,
  unit = "",
  track,
  ends,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  /** A CSS background drawn under the slider (the grit-to-shine gradient). */
  track?: string;
  ends?: [string, string];
  onChange: (v: number) => void;
}) {
  return (
    <label className="flex flex-col gap-1 px-2.5 py-1">
      <span className="flex items-baseline gap-1.5 text-xs">
        <span className="min-w-0 flex-1 text-ink">{label}</span>
        <span className="font-mono text-[11px] text-ink tabular-nums">
          {step >= 1 ? Math.round(value) : value.toFixed(2)}
          {unit}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        className={cn("h-1.5 w-full cursor-pointer", track && "appearance-none rounded-full")}
        style={track ? { background: track, accentColor: "var(--accent)" } : { accentColor: "var(--accent)" }}
      />
      {ends && (
        <span className="flex justify-between text-[10px] text-ink-muted">
          <span>{ends[0]}</span>
          <span>{ends[1]}</span>
        </span>
      )}
    </label>
  );
}

/** Top-down light direction: the dot is where the key light sits; nearer the middle is higher. */
function LightDial({
  azimuth,
  elevation,
  onAzimuth,
}: {
  azimuth: number;
  elevation: number;
  onAzimuth: (a: number) => void;
}) {
  const r = 18 * (1 - elevation / 90);
  const a = (azimuth * Math.PI) / 180;
  const set = (e: React.PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    const deg =
      (Math.atan2(e.clientY - b.top - b.height / 2, e.clientX - b.left - b.width / 2) * 180) / Math.PI;
    onAzimuth(Math.round((deg + 360) % 360));
  };
  return (
    <svg
      viewBox="-24 -24 48 48"
      className="size-12 shrink-0 cursor-pointer text-ink-muted"
      role="img"
      aria-label={`Light from ${Math.round(azimuth)}°, ${Math.round(elevation)}° up`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        set(e);
      }}
      onPointerMove={(e) => e.buttons && set(e)}
    >
      <circle r="20" fill="none" stroke="currentColor" strokeOpacity="0.35" />
      <circle r="10" fill="none" stroke="currentColor" strokeOpacity="0.15" />
      <line
        x1="0"
        y1="0"
        x2={Math.cos(a) * r}
        y2={Math.sin(a) * r}
        stroke="currentColor"
        strokeOpacity="0.5"
      />
      <circle cx={Math.cos(a) * r} cy={Math.sin(a) * r} r="3.5" fill="#f5c542" />
    </svg>
  );
}

// Rough, dark and grainy at the left; bright and polished at the right.
const GRIT_TO_SHINE =
  "repeating-linear-gradient(90deg, rgb(0 0 0 / 0.18) 0 1px, transparent 1px 3px) 0 0 / 40% 100% no-repeat, linear-gradient(90deg, #4b443d 0%, #7a7268 35%, #b9bcc2 75%, #ffffff 100%)";

const near = (a: Look["material"], b: Look["material"]) =>
  (Object.keys(a) as (keyof Look["material"])[]).every((k) => Math.abs(a[k] - b[k]) < 0.005);

function Switch({
  label,
  hint,
  on,
  onChange,
}: {
  label: string;
  hint?: string;
  on: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 px-2.5 py-1 text-[12px]" title={hint}>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-ink">{label}</span>
        {hint && <span className="text-[10px] leading-tight text-ink-muted">{hint}</span>}
      </span>
      <input
        type="checkbox"
        checked={on}
        onChange={(e) => onChange(e.target.checked)}
        className="accent-[var(--accent)]"
      />
    </label>
  );
}

/** Background, shape only and surface grid: one setting for every plot. */
function DisplayRows({ dims }: { dims: number }) {
  const { background, box, surfaceGrid, set } = useStage();
  const opts: [Background, string][] = [
    ["dark", "Black"],
    ["light", "White"],
  ];
  return (
    <>
      <div className="flex items-center gap-2 px-2.5 py-1 text-[12px]">
        <span className="min-w-0 flex-1 text-ink">Background</span>
        <div className="flex gap-1">
          {opts.map(([v, name]) => (
            <button
              key={v}
              type="button"
              aria-pressed={background === v}
              onClick={() => set({ background: v })}
              className={cn(
                "rounded-full border px-2 py-0.5 text-[11px]",
                background === v
                  ? "border-accent bg-accent text-accent-ink"
                  : "border-line bg-surface text-ink-muted hover:text-ink",
              )}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
      {dims === 3 && (
        <>
          <Switch
            label="Shape only"
            hint="Hides the box, grid walls, axes, ticks and labels."
            on={!box}
            onChange={(v) => set({ box: !v })}
          />
          <Switch label="Grid lines on surfaces" on={surfaceGrid} onChange={(v) => set({ surfaceGrid: v })} />
        </>
      )}
    </>
  );
}

const PRESET_NAMES: [QualityPreset, string][] = [
  ["fast", "Fast"],
  ["balanced", "Balanced"],
  ["pretty", "Pretty"],
];

/** Antialiasing, resolution and line drawing: one setting for every plot. */
function QualityRows() {
  const q = useQuality();
  const preset = presetOf(q);
  return (
    <>
      <div className="flex items-center gap-2 px-2.5 py-1 text-[12px]">
        <span className="min-w-0 flex-1 text-ink">Preset</span>
        <div className="flex gap-1">
          {PRESET_NAMES.map(([k, name]) => (
            <button
              key={k}
              type="button"
              aria-pressed={preset === k}
              onClick={() => q.set(QUALITY_PRESETS[k])}
              className={cn(
                "rounded-full border px-2 py-0.5 text-[11px]",
                preset === k
                  ? "border-accent bg-accent text-accent-ink"
                  : "border-line bg-surface text-ink-muted hover:text-ink",
              )}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
      <Switch
        label="Antialiasing"
        hint="Smooth edges (4x multisampling)."
        on={q.aa}
        onChange={(aa) => q.set({ aa })}
      />
      <Row
        label="Resolution"
        value={q.resScale}
        min={0.5}
        max={2}
        step={0.25}
        unit="×"
        ends={["faster", "sharper"]}
        onChange={(resScale) => q.set({ resScale })}
      />
      <Row
        label="Line thickness"
        value={q.lineWidth}
        min={0.5}
        max={3}
        step={0.05}
        unit="×"
        onChange={(lineWidth) => q.set({ lineWidth })}
      />
      <Row label="Line glow" value={q.lineGlow} onChange={(lineGlow) => q.set({ lineGlow })} />
    </>
  );
}

/**
 * Display, Lighting, Material and Render quality, each its own collapsible section. Shared by every panel showing
 * the same plot. `panel` is PlotView's own side panel; without it the rows bleed into the
 * inspector's padding.
 */
export function LookSections({
  spec,
  panel,
}: {
  spec: Pick<PlotSpec, "id" | "look" | "dims">;
  panel?: boolean;
}) {
  const { look, set, reset, saved, useForPlot, forgetForPlot } = usePlotLook(spec);
  const resetDisplay = () => useStage.getState().set({ background: "dark", box: true, surfaceGrid: false });
  const body = (c: React.ReactNode) => (panel ? c : <div className="-mx-2.5">{c}</div>);
  const display = (
    <Section id="display" title="Display" panel={panel} onReset={resetDisplay}>
      {body(<DisplayRows dims={spec.dims} />)}
    </Section>
  );
  const quality = (
    <Section
      id="quality"
      title="Render quality"
      panel={panel}
      onReset={() => useQuality.getState().set(QUALITY_PRESETS.balanced)}
    >
      {body(<QualityRows />)}
    </Section>
  );
  if (spec.dims !== 3)
    return (
      <>
        {display}
        {quality}
      </>
    );
  const light = (k: keyof Look["light"]) => (v: number) => set({ ...look, light: { ...look.light, [k]: v } });
  const mat = (k: keyof Look["material"]) => (v: number) =>
    set({ ...look, material: { ...look.material, [k]: v } });
  return (
    <>
      {display}
      <Section id="lighting" title="Lighting" panel={panel} onReset={() => reset("light")}>
        {body(
          <>
            <div className="flex items-center gap-2 pr-2.5">
              <div className="min-w-0 flex-1">
                <Row label="Brightness" value={look.light.intensity} max={2} onChange={light("intensity")} />
              </div>
              <LightDial
                azimuth={look.light.azimuth}
                elevation={look.light.elevation}
                onAzimuth={light("azimuth")}
              />
            </div>
            <Row label="Softness" value={look.light.softness} onChange={light("softness")} />
            <Row label="Ambient fill" value={look.light.ambient} onChange={light("ambient")} />
            <Row
              label="Direction"
              value={look.light.azimuth}
              max={360}
              step={1}
              unit="°"
              onChange={light("azimuth")}
            />
            <Row
              label="Height"
              value={look.light.elevation}
              min={0}
              max={90}
              step={1}
              unit="°"
              onChange={light("elevation")}
            />
          </>,
        )}
      </Section>
      <Section id="material" title="Material" panel={panel} onReset={() => reset("material")}>
        {body(
          <>
            <div className="flex flex-wrap gap-1 px-2.5 pb-1">
              {Object.entries(MATERIAL_PRESETS).map(([name, m]) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={near(look.material, m)}
                  onClick={() => set({ ...look, material: { ...m } })}
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-[11px]",
                    near(look.material, m)
                      ? "border-accent bg-accent text-accent-ink"
                      : "border-line bg-surface text-ink-muted hover:text-ink",
                  )}
                >
                  {name}
                </button>
              ))}
            </div>
            <Row
              label="Grit ↔ Shine"
              value={look.material.shine}
              track={GRIT_TO_SHINE}
              ends={["grit", "shine"]}
              onChange={mat("shine")}
            />
            <Row label="Metal" value={look.material.metal} onChange={mat("metal")} />
            <Row label="Glow" value={look.material.glow} onChange={mat("glow")} />
            <Row label="Glass" value={look.material.glass} onChange={mat("glass")} />
            <div className="flex flex-wrap items-center gap-x-2 px-2.5 pt-1 text-[11px]">
              {saved ? (
                <>
                  <span className="text-ink-muted">Lighting and material saved for this plot.</span>
                  <button type="button" className="text-accent hover:underline" onClick={forgetForPlot}>
                    Use my default
                  </button>
                </>
              ) : (
                <>
                  <span className="text-ink-muted">Your default for all 3D plots.</span>
                  <button type="button" className="text-accent hover:underline" onClick={useForPlot}>
                    Use for this plot
                  </button>
                </>
              )}
            </div>
          </>,
        )}
      </Section>
      {quality}
    </>
  );
}
